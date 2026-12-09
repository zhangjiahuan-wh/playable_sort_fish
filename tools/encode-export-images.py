"""Encode only an isolated export copy; keep source artwork and animation data untouched."""
import hashlib
import io
import json
import math
import pathlib
import sys
from PIL import Image, __version__ as pillow_version, features


def digest(data):
    return hashlib.sha256(data).hexdigest()


def scale_sprite_meta(meta, sx, sy):
    # Sprite dimensions and pixel UVs follow the resized image; normalized UVs,
    # UUIDs and texture sampling settings stay unchanged.
    for sub in meta.get('subMetas', {}).values():
        if sub.get('importer') != 'sprite-frame':
            continue
        data = sub['userData']
        for key in ('offsetX', 'trimX', 'width', 'rawWidth', 'borderLeft', 'borderRight'):
            if key in data:
                data[key] *= sx
        for key in ('offsetY', 'trimY', 'height', 'rawHeight', 'borderTop', 'borderBottom'):
            if key in data:
                data[key] *= sy
        vertices = data.get('vertices', {})
        for key in ('rawPosition', 'minPos', 'maxPos', 'uv'):
            values = vertices.get(key, [])
            stride = 2 if key == 'uv' else 3
            for i in range(0, len(values), stride):
                values[i] *= sx
                values[i + 1] *= sy


def encode(project, profile):
    parts = project.resolve().parts
    assert parts[-1] == 'project' and parts[-3] == 'playable-export' and parts[-4] == 'temp'
    assert len(parts[-2]) == 15 and parts[-2][8] == '-' and parts[-2].replace('-', '').isdigit()
    assert profile in ('lossless', 'compact') and features.check('webp'), 'Pillow with WebP support is required'
    images = []
    for source in sorted([*(project / 'assets/resources').rglob('*.png'),
                          *(project / 'assets/resources').rglob('*.tga')]):
        original = source.read_bytes()
        relative = source.relative_to(project).as_posix()
        meta_file = pathlib.Path(str(source) + '.meta')
        meta = json.loads(meta_file.read_text())
        assert meta['importer'] == 'image'
        particle = relative.startswith('assets/resources/unity/particles/')
        bubble_texture = relative in ('assets/resources/unity/particles/Tex_Paopao.png',
                                      'assets/resources/unity/particles/Tex_Paopao2.png')
        noise_texture = particle and pathlib.Path(relative).stem in (
            'H_Noise_152', 'H_Noise_348', 'H_Noise_192')
        # Noise textures are shader data, so encode them losslessly. The two
        # bubble color textures keep exact alpha and source dimensions.
        if particle and not (bubble_texture or noise_texture):
            with Image.open(source) as image:
                width, height = image.size
            record = {'path': relative, 'bytes': len(original), 'sha256': digest(original)}
            images.append({'uuid': meta['uuid'], 'codec': 'original-png', 'changed': False,
                           'width': width, 'height': height, 'inputWidth': width, 'inputHeight': height,
                           'rgbaIdentical': True, 'alphaIdentical': True, 'resized': False,
                           'skipReason': 'particle-texture-preserved', 'input': record, 'output': dict(record)})
            continue
        static_fish = source.parent == project / 'assets/resources/fish'
        # Color atlases may use lossy RGB with exact alpha. Shader inputs and UI
        # remain lossless; atlas dimensions and animation UVs never change.
        color_texture = (relative in ('assets/resources/unity/ui/background.png',
                                     'assets/resources/unity/ui-source/left_edge.png',
                                     'assets/resources/unity/ui-source/right_edge.png') or bubble_texture or static_fish
                         or relative.startswith('assets/resources/unity/motion/'))
        quality = 84 if relative == 'assets/resources/unity/ui/background.png' else 90
        lossy = profile == 'compact' and color_texture and not noise_texture
        with Image.open(source) as image:
            assert getattr(image, 'n_frames', 1) == 1
            rgba = image.convert('RGBA')
            original_size = rgba.size
            if profile == 'compact' and relative in (
                    'assets/resources/unity/ui-source/left_edge.png',
                    'assets/resources/unity/ui-source/right_edge.png'):
                scale = 0.8
                rgba = rgba.resize(tuple(max(1, round(v * scale)) for v in rgba.size), Image.Resampling.LANCZOS)
            elif profile == 'compact' and static_fish and max(rgba.size) > 435:
                scale = 435 / max(rgba.size)
                rgba = rgba.resize(tuple(max(1, round(v * scale)) for v in rgba.size), Image.Resampling.LANCZOS)
            encoded = io.BytesIO()
            rgba.save(encoded, format='WEBP', lossless=not lossy, exact=True, quality=quality if lossy else 100,
                      method=6, icc_profile=image.info.get('icc_profile', b''))
            data = encoded.getvalue()
        decoded = Image.open(io.BytesIO(data)).convert('RGBA')
        assert decoded.size == rgba.size, f'Dimensions changed: {relative}'
        assert decoded.getchannel('A').tobytes() == rgba.getchannel('A').tobytes(), f'Alpha changed: {relative}'
        if not lossy:
            # Includes RGB underneath fully transparent pixels: texture filtering must remain unchanged.
            assert decoded.tobytes() == rgba.tobytes(), f'Lossless pixel mismatch: {relative}'
        changed = len(data) < len(original)
        target = source.with_suffix('.webp') if changed else source
        metrics = {'rgbaIdentical': not lossy or decoded.tobytes() == rgba.tobytes(), 'alphaIdentical': True}
        if lossy and changed:
            from PIL import ImageChops, ImageStat
            # Compare composited colors: hidden RGB is irrelevant in a lossy color image, alpha stays exact.
            alpha = rgba.getchannel('A')
            mask = Image.merge('RGB', (alpha, alpha, alpha))
            difference = ImageChops.difference(ImageChops.multiply(rgba.convert('RGB'), mask),
                                              ImageChops.multiply(decoded.convert('RGB'), mask))
            stats = ImageStat.Stat(difference)
            mse = sum(v * v for v in stats.rms) / 3
            metrics.update(premultipliedRGBPSNR=10 * math.log10(255 * 255 / mse) if mse else None,
                           meanAbsolutePremultipliedRGBError=sum(stats.mean) / 3,
                           maxPremultipliedRGBError=max(high for low, high in difference.getextrema()))
        if changed:
            assert not target.exists() and not pathlib.Path(str(target) + '.meta').exists(), f'Target exists: {target}'
            meta['files'] = ['.json', '.webp']
            if rgba.size != original_size:
                scale_sprite_meta(meta, rgba.width / original_size[0], rgba.height / original_size[1])
            target.write_bytes(data)
            pathlib.Path(str(target) + '.meta').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n')
            source.unlink()
            meta_file.unlink()
        images.append({'uuid': meta['uuid'], 'codec': f'webp-q{quality}' if lossy and changed else 'webp-lossless-exact' if changed else 'original-png',
                       'changed': changed, 'width': rgba.width, 'height': rgba.height, **metrics,
                       'inputWidth': original_size[0], 'inputHeight': original_size[1],
                       'resized': changed and rgba.size != original_size,
                       'input': {'path': relative, 'bytes': len(original), 'sha256': digest(original)},
                       'output': {'path': target.relative_to(project).as_posix(), 'bytes': len(data) if changed else len(original),
                                  'sha256': digest(data if changed else original)}})
    return {'status': 'PASSED', 'encoder': {'name': 'Pillow', 'version': pillow_version, 'webp': features.version('webp')},
            'images': images, 'inputImageBytes': sum(i['input']['bytes'] for i in images),
            'outputImageBytes': sum(i['output']['bytes'] for i in images),
            'dimensionsChanged': any(i['resized'] for i in images)}


if __name__ == '__main__':
    assert len(sys.argv) == 3, 'Expected isolated project and profile'
    print(json.dumps(encode(pathlib.Path(sys.argv[1]), sys.argv[2]), ensure_ascii=False))
