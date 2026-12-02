<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

const THEME_UPDATE_REPOSITORY = 'Tamshen/Typecho-Theme-Tamshen';
const THEME_UPDATE_MAX_ZIP = 24 * 1024 * 1024;
const THEME_UPDATE_MAX_EXTRACTED = 64 * 1024 * 1024;

function themeUpdateVersion(string $value): ?string
{
    return preg_match('/\Av?(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\z/', $value)
        ? ltrim($value, 'v') : null;
}

function themeUpdateLocalVersion(string $root): ?string
{
    $index = $root . '/index.php';
    if (!is_file($index) || !is_readable($index)) return null;
    return themeUpdateVersion(\Typecho\Plugin::parseInfo($index)['version']);
}

// Use GitHub's ordinary public release links; do not query the REST API or trust third-party metadata.
function themeUpdateOpen(string $url, float $deadline): array
{
    if (!in_array('https', stream_get_wrappers(), true)) {
        throw new RuntimeException('服务器未启用 PHP HTTPS 文件访问。');
    }
    $parts = parse_url($url);
    $hosts = ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'];
    $remaining = $deadline - microtime(true);
    if (($parts['scheme'] ?? '') !== 'https' || !in_array($parts['host'] ?? '', $hosts, true)
        || isset($parts['user']) || isset($parts['pass']) || isset($parts['port']) || isset($parts['fragment'])
        || preg_match('/[\x00-\x20\x7f\\\\]/', $url) || $remaining <= 0) {
        throw new RuntimeException('GitHub 地址无效，或请求已超时。');
    }
    $context = stream_context_create([
        'http' => [
            'timeout' => min(12, $remaining),
            'follow_location' => 0,
            'ignore_errors' => true,
            'user_agent' => 'Typecho-Tamshen-ThemeUpdater'
        ],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]
    ]);
    $input = @fopen($url, 'rb', false, $context);
    if ($input === false) throw new RuntimeException('无法连接 GitHub，请检查服务器网络后重试。');

    $status = 0;
    $location = '';
    foreach (stream_get_meta_data($input)['wrapper_data'] ?? [] as $line) {
        if (preg_match('/^HTTP\/\S+\s+(\d{3})\b/i', $line, $matches)) {
            $status = (int) $matches[1];
            $location = '';
        } elseif (stripos($line, 'Location:') === 0) {
            $location = trim(substr($line, 9));
        }
    }
    return [$input, $status, $location];
}

function themeUpdateRejectStatus(int $status): void
{
    if ($status === 403 || $status === 429) {
        throw new RuntimeException('GitHub 暂时限制了访问，请稍后重试。');
    }
    throw new RuntimeException('GitHub 返回异常状态，请稍后重试。');
}

function themeUpdateFetch(string $url, $destination, int $limit, bool $allowMissing = false): bool
{
    $deadline = microtime(true) + 35;
    for ($hop = 0; $hop <= 3; $hop++) {
        [$input, $status, $location] = themeUpdateOpen($url, $deadline);
        try {
            if (in_array($status, [301, 302, 303, 307, 308], true) && $location !== '') {
                $url = $location;
                continue;
            }
            if ($allowMissing && $status === 404) return false;
            if ($status !== 200) themeUpdateRejectStatus($status);

            $bytes = 0;
            while (!feof($input)) {
                $chunk = fread($input, 65536);
                if ($chunk === false || ($chunk === '' && !feof($input)) || microtime(true) > $deadline) {
                    throw new RuntimeException('GitHub 响应读取失败或超时。');
                }
                $length = strlen($chunk);
                $bytes += $length;
                if ($bytes > $limit || fwrite($destination, $chunk) !== $length) {
                    throw new RuntimeException('GitHub 响应超过大小限制，或无法写入临时文件。');
                }
            }
            if (!$bytes) throw new RuntimeException('GitHub 返回了空响应。');
            return true;
        } finally {
            fclose($input);
        }
    }

    throw new RuntimeException('GitHub 下载重定向次数过多。');
}

function themeUpdateParseTag(string $location): string
{
    $base = 'https://github.com/' . THEME_UPDATE_REPOSITORY . '/releases';
    if ($location === $base || $location === $base . '/') {
        throw new RuntimeException('GitHub 暂无可用的正式发行版。');
    }
    $prefix = $base . '/tag/';
    $tag = str_starts_with($location, $prefix) ? substr($location, strlen($prefix)) : '';
    if (themeUpdateVersion($tag) === null) {
        throw new RuntimeException('GitHub 返回的正式发行版地址或版本号无效。');
    }
    return $tag;
}

function themeUpdateParseManifest(string $tag, string $body): array
{
    $version = themeUpdateVersion($tag);
    $manifest = json_decode($body, true, 8);
    if ($version === null || !is_array($manifest) || ($manifest['version'] ?? null) !== $version
        || ($manifest['file'] ?? null) !== 'tamshen-' . $version . '.zip'
        || !is_string($manifest['sha256'] ?? null) || !preg_match('/\A[a-f0-9]{64}\z/i', $manifest['sha256'])) {
        throw new RuntimeException('update.json 的版本、安装包文件名或 SHA-256 无效。');
    }
    return ['version' => $version, 'tag' => $tag, 'digest' => strtolower($manifest['sha256'])];
}

function themeUpdateLatest(?callable $open = null, ?callable $fetch = null): array
{
    $open = $open ?? 'themeUpdateOpen';
    $fetch = $fetch ?? 'themeUpdateFetch';
    $base = 'https://github.com/' . THEME_UPDATE_REPOSITORY . '/releases';
    [$input, $status, $location] = $open($base . '/latest', microtime(true) + 12);
    fclose($input);
    if ($status === 404) throw new RuntimeException('GitHub 暂无可用的正式发行版。');
    if (!in_array($status, [301, 302, 303, 307, 308], true)) themeUpdateRejectStatus($status);
    $tag = themeUpdateParseTag($location);

    // Pin the manifest and the ZIP to the same tag, even if a new release is published mid-check.
    $data = fopen('php://memory', 'w+b');
    try {
        if (!$fetch($base . '/download/' . $tag . '/update.json', $data, 4096, true)) {
            return ['version' => themeUpdateVersion($tag), 'tag' => $tag, 'digest' => null];
        }
        rewind($data);
        return themeUpdateParseManifest($tag, stream_get_contents($data));
    } finally {
        fclose($data);
    }
}

function themeUpdateIsMounted(string $root): bool
{
    if (PHP_OS_FAMILY !== 'Linux') return false;
    $lines = @file('/proc/self/mountinfo', FILE_IGNORE_NEW_LINES);
    if ($lines === false) return true; // Cannot safely rule out a bind mount.

    foreach ($lines as $line) {
        $mount = explode(' ', $line, 6)[4] ?? '';
        $mount = preg_replace_callback('/\\\\([0-7]{3})/', static fn ($match) => chr(octdec($match[1])), $mount);
        if (themeUpdateWithin($mount, $root)) return true;
    }
    return false;
}

function themeUpdateBlockReason(string $root): ?string
{
    clearstatcache(true);
    $realRoot = realpath($root);
    $themesDir = realpath(__TYPECHO_ROOT_DIR__ . __TYPECHO_THEME_DIR__);
    // Only replace the loaded theme in Typecho's theme directory, regardless of its folder name.
    if ($themesDir === false || $realRoot === false || is_link($root) || $realRoot !== $root
        || dirname($realRoot) !== $themesDir || $realRoot !== dirname(__DIR__)) {
        return '无法确认当前主题的真实安装目录，或路径包含符号链接，请手动更新。';
    }
    for ($dir = $realRoot; $dir !== dirname($dir); $dir = dirname($dir)) {
        if (file_exists($dir . '/.git') || is_link($dir . '/.git')) {
            return '检测到 Git 工作区，只支持检查版本。请通过 Git 更新，后台不会覆盖源码。';
        }
    }
    if (themeUpdateIsMounted($realRoot)) return '主题目录是独立挂载点，或无法确认挂载状态，请从部署端更新。';
    if ((defined('__TYPECHO_THEME_WRITEABLE__') && !__TYPECHO_THEME_WRITEABLE__)
        || !is_writable($realRoot) || !is_writable(dirname($realRoot))) {
        return '主题目录或其上级不可写，请从部署端更新。';
    }
    if (!class_exists('ZipArchive') || !method_exists('ZipArchive', 'open')
        || !method_exists('ZipArchive', 'getStream') || !method_exists('ZipArchive', 'getExternalAttributesIndex')) {
        return '服务器未启用可用的 PHP ZipArchive，不能在线安装，请手动更新。';
    }
    foreach (['mkdir', 'rename', 'chmod', 'flock', 'unlink', 'rmdir', 'ignore_user_abort', 'register_shutdown_function'] as $function) {
        if (!function_exists($function)) return '服务器禁用了 PHP ' . $function . '，不能在线安装，请手动更新。';
    }
    try {
        themeUpdateLockPath(themeUpdateWorkspace($realRoot, false));
    } catch (RuntimeException $error) {
        return $error->getMessage();
    }
    return null;
}

function themeUpdateWithin(string $path, string $parent): bool
{
    return $path === $parent || str_starts_with($path, rtrim($parent, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR);
}

function themeUpdateWorkspace(string $root, bool $create = true): string
{
    $public = @realpath(__TYPECHO_ROOT_DIR__);
    $document = @realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? '') ?: __TYPECHO_ROOT_DIR__);
    $site = @stat($root);
    if ($public === false || $document === false || $site === false) {
        throw new RuntimeException('无法确认网站公开目录或主题文件系统。');
    }
    $name = '.tamshen-update-' . substr(hash('sha256', $root), 0, 16);
    foreach (array_unique([dirname($document), dirname($public), sys_get_temp_dir()]) as $base) {
        $base = @realpath($base);
        if ($base === false) continue;
        $work = $base . DIRECTORY_SEPARATOR . $name;
        if (themeUpdateWithin($work, $public) || themeUpdateWithin($work, $document)) continue;
        $baseStat = @stat($base);
        if ($baseStat === false || $baseStat['dev'] !== $site['dev']) continue;
        if (is_link($work)) continue;
        if (!file_exists($work)) {
            if (!is_writable($base)) continue;
            if (!$create) return $work;
            @mkdir($work, 0700);
        }
        clearstatcache(true, $work);
        if (is_link($work) || !is_dir($work) || !is_writable($work) || (fileperms($work) & 0077) !== 0) continue;
        $workStat = @stat($work);
        if ($workStat !== false && $workStat['dev'] === $site['dev']
            && (!function_exists('posix_geteuid') || $workStat['uid'] === posix_geteuid())) return $work;
    }
    throw new RuntimeException('找不到与主题同一文件系统、且位于网站公开目录之外的私有更新位置，请手动更新。');
}

function themeUpdateLockPath(string $work): string
{
    $lock = $work . '/install.lock';
    if (is_link($lock) || (file_exists($lock) && (!is_file($lock) || !is_writable($lock)))) {
        throw new RuntimeException('主题更新锁不是可写的普通文件，不能在线安装。');
    }
    return $lock;
}

function themeUpdateExtract(string $file, string $stage): void
{
    $zip = new ZipArchive();
    if ($zip->open($file, ZipArchive::CHECKCONS) !== true) throw new RuntimeException('无法打开主题发布 ZIP。');

    try {
        if ($zip->numFiles < 1 || $zip->numFiles > 1024) throw new RuntimeException('主题发布包文件数量异常。');
        $seen = [];
        $total = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entry = $zip->statIndex($i);
            if ($entry === false) throw new RuntimeException('无法读取 ZIP 文件目录。');
            $name = $entry['name'];
            $directory = str_ends_with($name, '/');
            $path = $directory ? substr($name, 0, -1) : $name;
            if (strlen($path) > 240 || !preg_match('~\Atamshen(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\z~', $path)
                || (!$directory && $path === 'tamshen') || isset($seen[strtolower($path)])) {
                throw new RuntimeException('主题发布包包含无效或重复的文件路径。');
            }
            $seen[strtolower($path)] = true;
            if (!$zip->getExternalAttributesIndex($i, $os, $attributes)) {
                throw new RuntimeException('无法读取 ZIP 文件属性。');
            }
            $type = ($attributes >> 16) & 0170000;
            if ($type !== 0 && $type !== ($directory ? 0040000 : 0100000)) {
                throw new RuntimeException('主题发布包包含符号链接或其他不支持的文件。');
            }

            $target = $stage . '/' . $path;
            $parent = $directory ? $target : dirname($target);
            if (!is_dir($parent) && !@mkdir($parent, 0755, true)) throw new RuntimeException('无法创建暂存目录。');
            if ($directory) continue;

            $size = $entry['size'];
            $total += $size;
            if ($size < 0 || $size > 12 * 1024 * 1024 || $total > THEME_UPDATE_MAX_EXTRACTED) {
                throw new RuntimeException('主题发布包解压大小超过限制。');
            }
            $input = $zip->getStream($name);
            if ($input === false) throw new RuntimeException('无法读取 ZIP 内的文件。');
            try {
                $output = @fopen($target, 'xb');
                if ($output === false) throw new RuntimeException('无法写入主题暂存文件。');
                try {
                    if (stream_copy_to_stream($input, $output, $size + 1) !== $size
                        || !chmod($target, 0644)) {
                        throw new RuntimeException('主题文件解压不完整或权限设置失败。');
                    }
                } finally {
                    fclose($output);
                }
            } finally {
                fclose($input);
            }
        }
    } finally {
        $zip->close();
    }
}

function themeUpdateValidate(string $root, string $version): void
{
    foreach (['index.php', 'functions.php', 'static/css/style.min.css', 'static/js/theme.min.js'] as $relative) {
        $file = $root . '/' . $relative;
        if (is_link($file) || !is_file($file) || !is_readable($file) || filesize($file) === 0) {
            throw new RuntimeException('发布包缺少主题模板或已构建的前端资源。');
        }
    }
    $info = \Typecho\Plugin::parseInfo($root . '/index.php');
    if ($info['title'] !== 'Tamshen Blog' || themeUpdateVersion($info['version']) !== $version) {
        throw new RuntimeException('发布包主题名称或版本与 GitHub 发行版不一致。');
    }
}

function themeUpdateSwap(string $root, string $staged, string $backup, string $version): void
{
    themeUpdateValidate($staged, $version);
    if (file_exists($backup) || is_link($backup)) throw new RuntimeException('备份目录已存在，未安装更新。');
    $settled = false;
    // Catch a PHP shutdown between the two renames. Never replace an existing live directory here.
    register_shutdown_function(static function () use ($root, $backup, &$settled): void {
        if ($settled) return;
        clearstatcache(true);
        if (!file_exists($root) && !is_link($root) && is_dir($backup) && !@rename($backup, $root)) {
            error_log('Tamshen update shutdown recovery failed. Original directory: ' . $backup);
        }
    });
    if (!@rename($root, $backup)) {
        $settled = true;
        throw new RuntimeException('无法备份当前主题目录，未安装更新。');
    }
    try {
        if (!@rename($staged, $root)) throw new RuntimeException('无法安装新版主题，已恢复原版本。');
        clearstatcache(true);
        themeUpdateValidate($root, $version);
        $settled = true;
    } catch (Throwable $error) {
        clearstatcache(true);
        if ((is_dir($root) && !@rename($root, $staged)) || !@rename($backup, $root)) {
            error_log('Tamshen update rollback failed. Original theme backup: ' . $backup);
            throw new RuntimeException('更新失败且未能自动回滚，请根据服务器日志手动恢复主题目录。', 0, $error);
        }
        $settled = true;
        throw new RuntimeException('更新未通过安装复核，已恢复原版本。', 0, $error);
    }

    if (function_exists('opcache_invalidate')) {
        try {
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)) as $file) {
                if ($file->getExtension() === 'php') @opcache_invalidate($file->getPathname(), true);
            }
        } catch (Throwable $error) {
            error_log('Tamshen update OPcache invalidation failed: ' . $error->getMessage());
        }
    }
}

function themeUpdateRemoveJob(string $path): void
{
    if (is_link($path) || !is_dir($path)) {
        @unlink($path);
        return;
    }
    foreach (new FilesystemIterator($path) as $child) themeUpdateRemoveJob($child->getPathname());
    @rmdir($path);
}

function themeUpdateInstall(string $root, array $release, ?callable $fetch = null): void
{
    $version = $release['version'];
    if (themeUpdateVersion($release['tag']) !== $version || !preg_match('/\A[a-f0-9]{64}\z/', $release['digest'] ?? '')) {
        throw new RuntimeException('正式发行版版本或 SHA-256 无效。');
    }
    $fetch = $fetch ?? 'themeUpdateFetch';
    $reason = themeUpdateBlockReason($root);
    if ($reason !== null) throw new RuntimeException($reason);
    $root = realpath($root);
    $work = themeUpdateWorkspace($root);
    $lock = @fopen(themeUpdateLockPath($work), 'c');
    if ($lock === false) throw new RuntimeException('无法创建主题更新锁。');
    $job = null;
    // Closing the settings page must not interrupt the server while it is switching directories.
    $previousAbort = ignore_user_abort(true);

    try {
        if (!flock($lock, LOCK_EX | LOCK_NB)) throw new RuntimeException('已有主题更新正在运行，请稍后重试。');
        $current = themeUpdateLocalVersion($root);
        if ($current === null || !version_compare($version, $current, '>')) {
            throw new RuntimeException('当前版本无法识别或已不低于目标版本，请重新检查。');
        }

        $suffix = bin2hex(random_bytes(8));
        $candidate = $work . '/job-' . $suffix;
        if (!@mkdir($candidate, 0700)) throw new RuntimeException('无法创建私有更新暂存目录。');
        $job = $candidate;
        $zip = $job . '/release.zip';
        $output = @fopen($zip, 'xb');
        if ($output === false) throw new RuntimeException('无法写入主题发布包。');
        try {
            $url = 'https://github.com/' . THEME_UPDATE_REPOSITORY . '/releases/download/' . $release['tag']
                . '/tamshen-' . $version . '.zip';
            $fetch($url, $output, THEME_UPDATE_MAX_ZIP);
        } finally {
            fclose($output);
        }
        $actual = hash_file('sha256', $zip);
        if ($actual === false || !hash_equals($release['digest'], $actual)) {
            throw new RuntimeException('发布包 SHA-256 校验失败，未改动主题目录。');
        }

        themeUpdateExtract($zip, $job);
        $reason = themeUpdateBlockReason($root);
        if ($reason !== null) throw new RuntimeException($reason);
        if (themeUpdateLocalVersion($root) !== $current) {
            throw new RuntimeException('主题版本在下载期间发生变化，未安装更新。');
        }
        // 'tamshen' is the verified archive folder, not the live installation name.
        themeUpdateSwap($root, $job . '/tamshen', $work . '/backup-' . $current . '-'
            . gmdate('Ymd-His') . '-' . $suffix, $version);
    } finally {
        try {
            if ($job !== null) themeUpdateRemoveJob($job);
        } catch (Throwable $error) {
            error_log('Tamshen update temporary cleanup failed: ' . $error->getMessage());
        } finally {
            fclose($lock);
            ignore_user_abort((bool) $previousAbort);
        }
    }
}
