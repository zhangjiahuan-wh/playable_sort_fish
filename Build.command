#!/bin/sh
# Finder 双击启动；始终从本文件所在工程导出。
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1

# Finder 的 PATH 通常不包含用户安装的 Node。
PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
export PATH

pause_before_exit() {
    if [ -t 0 ]; then
        printf '\n按回车关闭窗口。'
        read -r ignored
    fi
}

cd "$project_dir" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' >/dev/null 2>&1; then
    printf '需要 Node.js 20 或更新版本。请安装后重新双击 Build.command。\n'
    pause_before_exit
    exit 1
fi

printf 'Fish Sort · 一键导出 HTML\n工程：%s\n\n' "$project_dir"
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
