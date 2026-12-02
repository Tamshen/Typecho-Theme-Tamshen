<?php
// php tools/test-update.php /path/to/typecho [dist/tamshen-version.zip]
if (PHP_SAPI !== 'cli' || !isset($argv[1]) || !is_file($argv[1] . '/var/Typecho/Plugin.php')) {
    fwrite(STDERR, "Usage: php tools/test-update.php /path/to/typecho [release.zip]\n");
    exit(2);
}

function themeUpdateTestAssert(bool $ok, string $label): void
{
    if (!$ok) throw new RuntimeException('FAIL: ' . $label);
}

function themeUpdateTestReject(callable $run, string $message): void
{
    try {
        $run();
    } catch (RuntimeException $error) {
        themeUpdateTestAssert(str_contains($error->getMessage(), $message), 'wrong error: ' . $error->getMessage());
        return;
    }
    throw new RuntimeException('FAIL: expected rejection containing ' . $message);
}

$base = realpath(sys_get_temp_dir()) . '/tamshen-test-' . bin2hex(random_bytes(8));
mkdir($base, 0700);
$workspace = null;
register_shutdown_function(static function () use ($base, &$workspace) {
    if (function_exists('themeUpdateRemoveJob')) {
        if ($workspace !== null) themeUpdateRemoveJob($workspace);
        themeUpdateRemoveJob($base);
    }
});
define('__TYPECHO_ROOT_DIR__', $base . '/public');
define('__TYPECHO_THEME_DIR__', '/usr/themes');
$_SERVER['DOCUMENT_ROOT'] = __TYPECHO_ROOT_DIR__;
require $argv[1] . '/var/Typecho/Plugin.php';
$themeDirectory = __TYPECHO_ROOT_DIR__ . __TYPECHO_THEME_DIR__;
$root = $themeDirectory . '/my-notes';
$otherTheme = $themeDirectory . '/tamshen';
mkdir($otherTheme, 0755, true);
mkdir($root . '/function', 0755, true);
copy(__DIR__ . '/../function/update.php', $root . '/function/update.php');
require $root . '/function/update.php';

$index = static fn (string $version) => "<?php\n/**\n * Test theme\n * @package Tamshen Blog\n * @version $version\n */\n";
file_put_contents($root . '/index.php', $index('2.0.0'));
file_put_contents($otherTheme . '/index.php', $index('2.0.0'));
file_put_contents($root . '/config.php', '<?php return ["fixture" => true];');
file_put_contents($root . '/old-file.txt', 'old version only');

$archive = $base . '/release.zip';
$createZip = static function (string $path, string $extra = '', bool $symlink = false) use ($index) {
    $zip = new ZipArchive();
    themeUpdateTestAssert($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true, 'create ZIP');
    $zip->addFromString('tamshen/index.php', $index('2.0.1'));
    $zip->addFromString('tamshen/functions.php', '<?php // new release');
    $zip->addFromString('tamshen/static/css/style.min.css', 'body{}');
    $zip->addFromString('tamshen/static/js/theme.min.js', ';');
    if ($extra !== '') {
        $zip->addFromString($extra, 'fixture');
        if ($symlink) $zip->setExternalAttributesName($extra, ZipArchive::OPSYS_UNIX, 0120777 << 16);
    }
    $zip->close();
};
$createZip($archive);
$releaseBase = 'https://github.com/Tamshen/Typecho-Theme-Tamshen/releases';
$open = static function (string $url) use ($releaseBase): array {
    themeUpdateTestAssert($url === $releaseBase . '/latest', 'use the ordinary release URL, not the REST API');
    return [fopen('php://memory', 'rb'), 302, $releaseBase . '/tag/v2.0.1'];
};
$manifest = ['version' => '2.0.1', 'file' => 'tamshen-2.0.1.zip', 'sha256' => hash_file('sha256', $archive)];
$release = themeUpdateLatest($open, static function (string $url, $stream, int $limit, bool $allowMissing) use ($releaseBase, $manifest): bool {
    themeUpdateTestAssert($url === $releaseBase . '/download/v2.0.1/update.json', 'pin the manifest to the latest tag');
    themeUpdateTestAssert($allowMissing && $limit === 4096, 'allow a missing manifest and bound its size');
    fwrite($stream, json_encode($manifest));
    return true;
});
themeUpdateTestAssert($release === ['version' => '2.0.1', 'tag' => 'v2.0.1', 'digest' => $manifest['sha256']], 'official release manifest');
themeUpdateTestAssert(themeUpdateLatest($open, static fn () => false) === ['version' => '2.0.1', 'tag' => 'v2.0.1', 'digest' => null], 'report version without an install manifest');
themeUpdateTestReject(static fn () => themeUpdateParseTag($releaseBase . '/tag/v2.0.1-beta'), '版本号无效');
themeUpdateTestReject(static fn () => themeUpdateParseTag('https://example.invalid/releases/tag/v2.0.1'), '版本号无效');
themeUpdateTestReject(static fn () => themeUpdateParseManifest('v2.0.2', json_encode($manifest)), 'update.json');
themeUpdateTestReject(static fn () => themeUpdateParseManifest('v2.0.1', json_encode(array_replace($manifest, ['file' => 'other.zip']))), 'update.json');
themeUpdateTestReject(static fn () => themeUpdateParseManifest('v2.0.1', json_encode(array_replace($manifest, ['sha256' => 'invalid']))), 'update.json');

$fetch = static function (string $url, $stream, int $limit) use ($archive, $releaseBase) {
    themeUpdateTestAssert(filesize($archive) <= $limit && $url === $releaseBase . '/download/v2.0.1/tamshen-2.0.1.zip', 'version-pinned asset');
    fwrite($stream, file_get_contents($archive));
};

file_put_contents($root . '/.git', 'fixture git worktree marker');
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), 'Git 工作区');
unlink($root . '/.git');
symlink($root, dirname($root) . '/alias');
themeUpdateTestAssert(themeUpdateBlockReason(dirname($root) . '/alias') !== null, 'symbolic link rejected');
themeUpdateTestReject(static fn () => themeUpdateInstall($otherTheme, $release, $fetch), '无法确认当前主题');

$candidate = themeUpdateWorkspace($root, false);
themeUpdateTestAssert(dirname($candidate) === realpath(sys_get_temp_dir()), 'uses only the PHP default temporary directory');
themeUpdateTestAssert(!file_exists($candidate) && themeUpdateBlockReason($root) === null && !file_exists($candidate), 'checking does not create the workspace');
$_SERVER['DOCUMENT_ROOT'] = realpath(sys_get_temp_dir());
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '位于网站公开目录内');
$_SERVER['DOCUMENT_ROOT'] = __TYPECHO_ROOT_DIR__;
symlink($base, $candidate);
try {
    themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '私有更新位置');
} finally {
    unlink($candidate);
}
$workspace = themeUpdateWorkspace($root);
themeUpdateTestAssert(!themeUpdateWithin($workspace, __TYPECHO_ROOT_DIR__), 'backup outside document root');
mkdir($workspace . '/install.lock');
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '可写的普通文件');
rmdir($workspace . '/install.lock');
$lock = fopen($workspace . '/install.lock', 'c');
flock($lock, LOCK_EX);
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '已有主题更新');
fclose($lock);

themeUpdateTestReject(static fn () => themeUpdateInstall($root, array_replace($release, ['digest' => str_repeat('0', 64)]), $fetch), 'SHA-256 校验失败');
themeUpdateTestAssert(themeUpdateLocalVersion($root) === '2.0.0', 'checksum failure leaves existing version intact');

$parent = dirname($root);
chmod($parent, 0555);
clearstatcache(true, $parent);
try {
    if (!is_writable($parent)) {
        themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '不可写');
    }
} finally {
    chmod($parent, 0755);
}
$abortMode = ignore_user_abort();
$interrupted = static function (string $url, $stream) use ($archive): void {
    themeUpdateTestAssert((bool) ignore_user_abort(), 'client disconnect cannot abort active install');
    fwrite($stream, substr(file_get_contents($archive), 0, 32));
    throw new RuntimeException('fixture download interrupted');
};
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $interrupted), 'fixture download interrupted');
themeUpdateTestAssert(ignore_user_abort() === $abortMode && glob($workspace . '/job-*') === [], 'interrupted download restores request mode and clears staging');

$bad = $base . '/bad.zip';
$createZip($bad, 'not-tamshen/extra.txt');
$invalidRelease = array_replace($release, ['digest' => hash_file('sha256', $bad)]);
$badFetch = static function (string $url, $stream) use ($bad): void { fwrite($stream, file_get_contents($bad)); };
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $invalidRelease, $badFetch), '无效或重复');
themeUpdateTestAssert(themeUpdateLocalVersion($root) === '2.0.0' && is_file($root . '/old-file.txt') && glob($workspace . '/job-*') === [], 'partial extraction only touched disposable staging');
themeUpdateTestReject(static fn () => themeUpdateExtract($bad, $base . '/bad-stage'), '无效或重复');
$createZip($bad, 'tamshen/link', true);
themeUpdateTestReject(static fn () => themeUpdateExtract($bad, $base . '/link-stage'), '符号链接');

// Placing the staged fixture inside the old directory forces the second rename to fail.
themeUpdateExtract($archive, $root . '/staging');
themeUpdateTestReject(static fn () => themeUpdateSwap($root, $root . '/staging/tamshen', $base . '/rollback', '2.0.1'), '已恢复原版本');
themeUpdateTestAssert(themeUpdateLocalVersion($root) === '2.0.0', 'failed directory replacement restores the old theme');

themeUpdateInstall($root, $release, $fetch);
themeUpdateTestAssert(themeUpdateLocalVersion($root) === '2.0.1', 'installs the official ZIP into the renamed theme directory');
themeUpdateTestAssert(themeUpdateLocalVersion($otherTheme) === '2.0.0', 'does not replace a neighboring theme named tamshen');
$backups = glob($workspace . '/backup-*', GLOB_ONLYDIR);
themeUpdateTestAssert(count($backups) === 1 && is_file($backups[0] . '/old-file.txt') && !file_exists($root . '/old-file.txt'), 'keeps a full backup instead of merging');
themeUpdateTestAssert(!file_exists($root . '/config.php') && file_get_contents($backups[0] . '/config.php') === '<?php return ["fixture" => true];', 'does not migrate local config into the new theme');
themeUpdateTestAssert(glob($workspace . '/job-*') === [], 'removes download and staging files');
themeUpdateTestReject(static fn () => themeUpdateInstall($root, $release, $fetch), '已不低于目标版本');

if (isset($argv[2])) {
    themeUpdateExtract($argv[2], $base . '/package');
    $package = $base . '/package/tamshen';
    $version = themeUpdateLocalVersion($package);
    themeUpdateTestAssert($version !== null, 'release archive contains a stable version');
    themeUpdateTestAssert(!file_exists($package . '/config.php'), 'release archive excludes local configuration');
    themeUpdateValidate($package, $version);
}

echo "PASS: release metadata, blocked install paths, locking, SHA-256, ZIP validation, backup, swap, and rollback\n";
