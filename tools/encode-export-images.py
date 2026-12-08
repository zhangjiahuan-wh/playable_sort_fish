"""Encode only an isolated export copy; preserve UUIDs, dimensions, UVs and source artwork."""
import hashlib
import io
import json
import math
import pathlib
import sys
from PIL import Image, __version__ as pillow_version, features


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(project, profile):
    parts = project.resolve().parts
    assert parts[-1] == 'project' and parts[-3] == 'playable-export' and parts[-4] == 'temp'
    assert len(parts[-2]) == 15 and parts[-2][8] == '-' and parts[-2].replace('-', '').isdigit()
    assert profile in ('lossless', 'compact') and features.check('webp'), 'Pillow with WebP support is required'
    images = []
    for source in sorted((project / 'assets/resources').rglob('*.png')):
        original = source.read_bytes()
        relative = source.relative_to(project).as_posix()
        meta_file = pathlib.Path(str(source) + '.meta')
        meta = json.loads(meta_file.read_text())
        assert meta['importer'] == 'image'
        # Keep animated atlases, UI and all shader/particle inputs pixel-identical.
        quality = 90 if relative == 'assets/resources/unity/ui/background.png' else 95
        lossy = profile == 'compact' and (relative == 'assets/resources/unity/ui/background.png'
                                        or source.parent == project / 'assets/resources/fish')
        with Image.open(source) as image:
            assert getattr(image, 'n_frames', 1) == 1
            rgba = image.convert('RGBA')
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
            # All subMeta geometry, original sizes, trim rectangles and texture settings are preserved.
            target.write_bytes(data)
            pathlib.Path(str(target) + '.meta').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n')
            source.unlink()
            meta_file.unlink()
        images.append({'uuid': meta['uuid'], 'codec': f'webp-q{quality}' if lossy and changed else 'webp-lossless-exact' if changed else 'original-png',
                       'changed': changed, 'width': rgba.width, 'height': rgba.height, **metrics,
                       'input': {'path': relative, 'bytes': len(original), 'sha256': digest(original)},
                       'output': {'path': target.relative_to(project).as_posix(), 'bytes': len(data) if changed else len(original),
                                  'sha256': digest(data if changed else original)}})
    return {'status': 'PASSED', 'encoder': {'name': 'Pillow', 'version': pillow_version, 'webp': features.version('webp')},
            'images': images, 'inputImageBytes': sum(i['input']['bytes'] for i in images),
            'outputImageBytes': sum(i['output']['bytes'] for i in images)}


if __name__ == '__main__':
    assert len(sys.argv) == 3, 'Expected isolated project and profile'
    print(json.dumps(encode(pathlib.Path(sys.argv[1]), sys.argv[2]), ensure_ascii=False))
