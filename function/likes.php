<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function themeCanLikePost(\Widget\Archive $archive): bool
{
    return $archive->is('post') && (int) $archive->cid > 0
        && $archive->type === 'post' && $archive->status === 'publish'
        && !$archive->hidden && !$archive->parameter->preview && !$archive->parameter->isFeed
        && (int) $archive->created <= \Typecho\Date::time();
}

// 匿名浏览器令牌用于校验提交，不要求登录，也不在数据库保存访客信息。
function themeLikeVisitor(bool $create = false): string
{
    $value = \Typecho\Cookie::get('theme_like_visitor');
    $secret = (string) \Widget\Options::alloc()->secret;
    if (is_string($value) && preg_match('/^([a-f0-9]{64})\.([a-f0-9]{64})$/D', $value, $match)
        && hash_equals(hash_hmac('sha256', $match[1], $secret), $match[2])) {
        return $match[1];
    }
    if (!$create) return '';

    $id = bin2hex(random_bytes(32));
    \Typecho\Cookie::set('theme_like_visitor', $id . '.' . hash_hmac('sha256', $id, $secret),
        \Typecho\Date::time() + 365 * 86400);
    return $id;
}

function themeLikeToken(int $cid, string $visitor): string
{
    return \Widget\Security::alloc()->getToken('theme-like:' . $cid . ':' . $visitor);
}

function themeLikeRecord(int $cid): ?array
{
    $db = \Typecho\Db::get();
    return $db->fetchRow($db->select('type', 'str_value', 'int_value', 'float_value')->from('table.fields')
        ->where('cid = ?', $cid)->where('name = ?', 'theme_likes')->limit(1));
}

function themeLikeValue(?array $record): int
{
    if ($record === null) return 0;
    if (!in_array($record['type'], array('str', 'int', 'float'), true)) {
        throw new \RuntimeException('Invalid like field type');
    }
    return max(0, (int) $record[$record['type'] . '_value']);
}

function themePostLikeState(int $cid): array
{
    try {
        return array('count' => themeLikeValue(themeLikeRecord($cid)),
            'liked' => \Typecho\Cookie::get('theme_liked_' . $cid) === '1', 'available' => true);
    } catch (\Exception $error) {
        return array('count' => 0, 'liked' => false, 'available' => false);
    }
}

function themeSavePostLike(int $cid): int
{
    $db = \Typecho\Db::get();
    $cookieKey = 'theme_liked_' . $cid;
    if (\Typecho\Cookie::get($cookieKey) === '1') return themeLikeValue(themeLikeRecord($cid));

    for ($attempt = 0; $attempt < 8; $attempt++) {
        $record = themeLikeRecord($cid);
        $count = themeLikeValue($record) + 1;
        $values = array('type' => 'str', 'str_value' => (string) $count, 'int_value' => 0, 'float_value' => 0);
        if ($record === null) {
            try {
                $db->query($db->insert('table.fields')->rows(array_merge(
                    array('cid' => $cid, 'name' => 'theme_likes'), $values)));
            } catch (\Typecho\Db\Exception $error) {
                if (themeLikeRecord($cid) === null) throw $error;
                continue;
            }
        } else {
            // 用旧值作为更新条件，避免不同访客同时点赞时覆盖彼此的计数。
            $column = $record['type'] . '_value';
            $updated = $db->query($db->update('table.fields')->rows($values)
                ->where('cid = ?', $cid)->where('name = ?', 'theme_likes')
                ->where('type = ?', $record['type'])->where($column . ' = ?', $record[$column]));
            if ($updated < 1) continue;
        }
        \Typecho\Cookie::set($cookieKey, '1', \Typecho\Date::time() + 365 * 86400);
        return $count;
    }
    throw new \RuntimeException('Like field is busy');
}

function themeLikeResponse(\Widget\Archive $archive, array $payload, int $status = 200): void
{
    $request = \Typecho\Request::getInstance();
    $response = new \Typecho\Widget\Response($request, \Typecho\Response::getInstance());
    $response->setHeader('Cache-Control', 'private, no-store');
    $response->setStatus($status);
    $acceptsJson = strpos((string) $request->getHeader('Accept'), 'application/json') !== false;
    if (!$acceptsJson && $status === 200) {
        $response->setStatus(303)->setHeader('Location', (string) $archive->permalink)->throwContent('');
    }
    if (!$acceptsJson) {
        $message = htmlspecialchars($payload['message'], ENT_QUOTES, 'UTF-8');
        $url = htmlspecialchars((string) $archive->permalink, ENT_QUOTES, 'UTF-8');
        $response->throwContent('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
            . '<title>点赞未完成</title><p>' . $message . '</p><p><a href="' . $url . '">返回文章重试</a></p></html>');
    }
    $response->throwJson($payload);
}

function themeHandlePostLike(\Widget\Archive $archive): void
{
    $request = \Typecho\Request::getInstance();
    if ($request->get('theme_like') === null) {
        if ($request->isGet() && themeCanLikePost($archive)) {
            // 必须在输出 HTML 前设置 Cookie；访客状态和令牌不能被共享页面缓存。
            themeLikeVisitor(true);
            \Typecho\Response::getInstance()->setHeader('Cache-Control', 'private, no-store');
        }
        return;
    }
    if (!$request->isPost()) {
        \Typecho\Response::getInstance()->setHeader('Allow', 'POST');
        themeLikeResponse($archive, array('success' => false, 'message' => '请使用点赞按钮提交。'), 405);
    }
    if (!themeCanLikePost($archive)) {
        themeLikeResponse($archive, array('success' => false, 'message' => '这篇内容暂不支持点赞。'), 403);
    }

    $visitor = themeLikeVisitor();
    $token = $request->get('theme_like_token');
    if ($visitor === '' || !is_string($token)
        || !hash_equals(themeLikeToken((int) $archive->cid, $visitor), $token)) {
        themeLikeResponse($archive, array('success' => false, 'message' => '验证已失效，请启用 Cookie 并刷新页面后重试。'), 403);
    }

    try {
        $count = themeSavePostLike((int) $archive->cid);
    } catch (\Exception $error) {
        themeLikeResponse($archive, array('success' => false, 'message' => '点赞暂未完成，请稍后重试。'), 503);
    }
    themeLikeResponse($archive, array('success' => true, 'count' => $count, 'liked' => true));
}
