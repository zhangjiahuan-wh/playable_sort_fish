#!/bin/sh
# Finder 双击启动；始终从本文件所在工程导出。
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1

# Finder 的 PATH 通常不包含 Homebrew 安装的 Node 和 Python。
PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
export PATH

pause_before_exit() {
    if [ -t 0 ]; then
        printf '\n按回车关闭窗口。'
        read -r ignored
    fi
}

pillow_ready() {
    "$1" -c 'from PIL import features; raise SystemExit(not features.check("webp"))' >/dev/null 2>&1
}

prepare_export_python() {
    if [ "${EXPORT_OPTIMIZATION:-compact}" = none ]; then
        return 0
    fi

    if [ -n "${PYTHON:-}" ]; then
        if pillow_ready "$PYTHON"; then
            return 0
        fi
        printf 'PYTHON 指定的解释器无法加载支持 WebP 的 Pillow：%s\n' "$PYTHON" >&2
        return 1
    fi

    venv="$project_dir/temp/export-venv"
    export_python="$venv/bin/python"
    if ! pillow_ready "$export_python"; then
        if ! "$export_python" -c 'pass' >/dev/null 2>&1; then
            if ! python_base=$(command -v python3.14 || command -v python3); then
                printf '图片优化需要 Python 3。请安装后重新双击 Build.command。\n' >&2
                return 1
            fi
            "$python_base" -m venv "$venv" || return 1
        fi
        printf '正在为本工程安装图片编码依赖 Pillow…\n'
        "$export_python" -m pip install --upgrade Pillow || return 1
        if ! pillow_ready "$export_python"; then
            printf '图片编码需要支持 WebP 的 Pillow。\n' >&2
            return 1
        fi
    fi

    PYTHON="$export_python"
    export PYTHON
}

cd "$project_dir" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' >/dev/null 2>&1; then
    printf '需要 Node.js 20 或更新版本。请安装后重新双击 Build.command。\n'
    pause_before_exit
    exit 1
fi

printf 'Fish Sort · 一键导出 HTML\n工程：%s\n\n' "$project_dir"
if ! prepare_export_python; then
    printf '\n未能准备图片编码环境，导出尚未开始。请查看上方错误。\n'
    pause_before_exit
    exit 1
fi

printf '使用磁盘上已保存的场景、关卡和资源。\n正在构建、封装和验证，请勿关闭窗口…\n\n'

# 与 npm run export:playable 使用同一入口，保留原有导出与验证流程。
node "$project_dir/tools/export-playable.cjs"
result=$?

if [ "$result" -eq 0 ]; then
    printf '\n导出成功！HTML 位于：\n%s/output/<本次时间>/playable_sort_fish.html\n' "$project_dir"
    printf '构建及验证记录位于 records/ 对应时间目录。\n'
else
    printf '\n导出失败（退出码 %s）。请查看上方错误及 temp/playable-export/ 本次日志。\n' "$result"
fi

pause_before_exit
exit "$result"
