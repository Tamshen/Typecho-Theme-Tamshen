<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

require_once __DIR__ . '/update.php';

function themeUpdateTarget(): string
{
    $options = \Widget\Options::alloc();
    // Use the configured path to detect symlinks before resolving to the loaded theme.
    return dirname($options->themeFile($options->theme, 'index.php'));
}

function themeUpdateStoreRelease(array $release): void
{
    $expires = time() + 900;
    $payload = base64_encode(json_encode($release + ['expires' => $expires], JSON_THROW_ON_ERROR));
    $token = \Widget\Security::alloc()->getToken('theme_update_release:' . $payload);
    \Typecho\Cookie::set('theme_update_release', $payload . '.' . $token, $expires);
}

function themeUpdateReadRelease(): ?array
{
    $cookie = \Typecho\Cookie::get('theme_update_release', '');
    if (strlen($cookie) > 512 || !str_contains($cookie, '.')) return null;
    [$payload, $token] = explode('.', $cookie, 2);
    if (!hash_equals(\Widget\Security::alloc()->getToken('theme_update_release:' . $payload), $token)) return null;
    $decoded = base64_decode($payload, true);
    $release = $decoded === false ? null : json_decode($decoded, true);
    if (!is_array($release) || ($release['expires'] ?? 0) < time() || !is_string($release['tag'] ?? null)
        || themeUpdateVersion($release['tag']) !== ($release['version'] ?? '')
        || (isset($release['digest']) && !preg_match('/\A[a-f0-9]{64}\z/', $release['digest']))) {
        return null;
    }
    return $release;
}

function themeUpdateAddPanel(\Typecho\Widget\Helper\Form $form): void
{
    if (!defined('__TYPECHO_ADMIN__') || !__TYPECHO_ADMIN__) return;
    $root = themeUpdateTarget();
    $current = themeUpdateLocalVersion($root);
    $release = themeUpdateReadRelease();
    $available = $release !== null && $current !== null && version_compare($release['version'], $current, '>');
    $blocked = themeUpdateBlockReason($root);
    $summary = '当前版本：' . ($current ?? '无法识别') . '。';
    if ($release !== null) {
        $summary .= ' GitHub 最新正式版：' . $release['version'] . '。';
        if ($current !== null && !$available) $summary .= ' 当前无需更新。';
    }

    $html = '<li><label class="typecho-label">主题在线更新</label>'
        . '<p class="description">' . htmlspecialchars($summary, ENT_QUOTES, 'UTF-8') . '</p>'
        // Typecho's form script disables <button> submitters before serialization.
        . '<input class="btn" type="submit" name="theme_update_action" value="检查更新" formnovalidate> '
        . '<a href="https://github.com/' . THEME_UPDATE_REPOSITORY . '/releases">查看发行说明</a>';
    if ($blocked !== null) {
        $html .= '<p class="description">' . htmlspecialchars($blocked, ENT_QUOTES, 'UTF-8') . '</p>';
    } elseif ($available && $release['digest'] === null) {
        $html .= '<p class="description">该发行版没有 update.json 校验清单，请前往发行页手动下载安装包。</p>';
    } elseif ($available) {
        // The version is strictly validated before it can enter this attribute.
        $version = $release['version'];
        $html .= '<p class="description">更新会替换整个主题目录，不合并手动修改；当前主题文件会备份。'
            . '数据库里的主题设置不会被覆盖。未保存的表单设置不会一并保存。</p>'
            . '<input class="btn" type="submit" name="theme_update_action" value="更新至 ' . $version . '" formnovalidate'
            . ' onclick="return confirm(\'确定安装新版并替换当前主题文件吗？\')">';
    }
    $panel = new \Typecho\Widget\Helper\Layout('ul', ['class' => 'typecho-option']);
    $form->addItem($panel->html($html . '</li>'));
}

function themeUpdateHandleRequest($action): void
{
    $request = \Typecho\Request::getInstance();
    if (!$request->isPost()) throw new \Typecho\Widget\Exception('更新操作仅接受 POST 请求。', 405);
    \Widget\User::alloc()->pass('administrator');
    \Widget\Security::alloc()->protect();
    $root = themeUpdateTarget();

    try {
        if ($action === '检查更新') {
            \Typecho\Cookie::delete('theme_update_release');
            themeUpdateStoreRelease(themeUpdateLatest());
            $notice = '已检查 GitHub 正式版。';
        } else {
            $release = themeUpdateReadRelease();
            if ($release === null || $release['digest'] === null || $action !== '更新至 ' . $release['version']) {
                throw new RuntimeException('更新确认已过期，或没有可用安装包，请重新检查更新。');
            }
            themeUpdateInstall($root, $release);
            \Typecho\Cookie::delete('theme_update_release');
            $notice = '主题已更新至 ' . $release['version'] . '，旧主题文件已备份。';
        }
        \Widget\Notice::alloc()->set($notice, 'success');
    } catch (RuntimeException $error) {
        \Widget\Notice::alloc()->set($error->getMessage(), 'error');
    } catch (Throwable $error) {
        error_log('Tamshen update: ' . $error->getMessage());
        \Widget\Notice::alloc()->set('主题更新操作失败，请查看服务器日志。', 'error');
    }

    $admin = \Widget\Options::alloc()->adminUrl;
    $response = new \Typecho\Widget\Response($request, \Typecho\Response::getInstance());
    $response->redirect(\Typecho\Common::url('options-theme.php', $admin));
}
