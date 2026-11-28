<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function tamshenGetAdminToolbar(\Widget\Archive $archive): array
{
    $user = \Widget\User::alloc();
    if (!$user->hasLogin()) return array();

    $options = \Widget\Options::alloc();
    $links = array(
        array(
            'label' => '管理后台',
            'compactLabel' => '后台',
            'url' => $options->adminUrl(null, true)
        )
    );

    if ($user->pass('contributor', true)) {
        $links[] = array(
            'label' => '撰写文章',
            'compactLabel' => '撰写',
            'url' => $options->adminUrl('write-post.php', true)
        );
    }

    $editUrl = '';
    $editLabel = '';

    // 页面编辑要求 editor，文章编辑要求 contributor，并且通过内容自身的所有权检查。
    $isPost = $archive->is('post');
    $isPage = $archive->is('page');
    if (($isPost || $isPage) && (int) $archive->cid > 0
        && $user->pass($isPage ? 'editor' : 'contributor', true)
        && $archive->allow('edit')) {
        $editLabel = $isPage ? '编辑页面' : '编辑文章';
        $editUrl = $options->adminUrl(
            ($isPage ? 'write-page.php' : 'write-post.php') . '?cid=' . (int) $archive->cid,
            true
        );
        $links[] = array(
            'label' => $editLabel,
            'compactLabel' => $editLabel,
            'url' => $editUrl,
            'editor' => true
        );
    }

    return array(
        'links' => $links,
        'editUrl' => $editUrl,
        'editLabel' => $editLabel,
        'userName' => (string) ($user->screenName ?: $user->name),
        'profileUrl' => (string) $options->profileUrl,
        // 使用 Typecho 生成的带令牌退出地址，不能手工拼接 action/logout。
        'logoutUrl' => (string) $options->logoutUrl
    );
}
