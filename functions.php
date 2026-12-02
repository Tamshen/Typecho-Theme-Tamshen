<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

require_once __DIR__ . '/function/views.php';
require_once __DIR__ . '/function/template.php';
require_once __DIR__ . '/function/icons.php';
require_once __DIR__ . '/function/comments.php';
require_once __DIR__ . '/function/admin.php';
require_once __DIR__ . '/function/links.php';
require_once __DIR__ . '/function/likes.php';

function themeInit(\Widget\Archive $archive)
{
    themeHandlePostLike($archive);
}

function getThemeVersion(): string
{
    static $version;
    if ($version === null) {
        $info = \Typecho\Plugin::parseInfo(__DIR__ . '/index.php');
        $version = !empty($info['version']) ? (string) $info['version'] : '1.0.0';
    }
    return $version;
}

function themeConfig($form)
{
    require_once __DIR__ . '/function/settings.php';
    $savingForm = themeSettingsRequestAction() === null;

    $logoUrl = new \Typecho\Widget\Helper\Form\Element\Text(
        'logoUrl', null, null, _t('导航 Logo'), _t('留空时显示站点标题。')
    );
    if ($savingForm) $logoUrl->addRule('url', _t('请填写正确的 URL 地址'));
    $form->addInput($logoUrl);

    $homeKicker = new \Typecho\Widget\Helper\Form\Element\Text(
        'homeKicker', null, 'Hello World / Latest', _t('首页导语标签'), _t('显示在首页主标题上方。')
    );
    $form->addInput($homeKicker);

    $homeIntroTitle = new \Typecho\Widget\Helper\Form\Element\Textarea(
        'homeIntroTitle', null, "记录设计、技术\n与生活的灵感。", _t('首页主标题'), _t('支持换行。')
    );
    $form->addInput($homeIntroTitle);

    $defaultCover = new \Typecho\Widget\Helper\Form\Element\Text(
        'defaultCover', null, null, _t('默认文章封面'), _t('文章没有 cover/thumb 字段和正文图片时使用。')
    );
    if ($savingForm) $defaultCover->addRule('url', _t('请填写正确的 URL 地址'));
    $form->addInput($defaultCover);

    $footerSince = new \Typecho\Widget\Helper\Form\Element\Text(
        'footerSince', null, '2017', _t('版权起始年份'), _t('例如 2017。')
    );
    $form->addInput($footerSince);

    $showThemeCredit = new \Typecho\Widget\Helper\Form\Element\Radio(
        'showThemeCredit',
        array('1' => _t('显示'), '0' => _t('隐藏')),
        '1',
        _t('主题设计署名'),
        _t('控制页脚是否显示 Theme Design By TAMSHEN。')
    );
    $form->addInput($showThemeCredit);

    $enableCodeHighlight = new \Typecho\Widget\Helper\Form\Element\Radio(
        'enableCodeHighlight',
        array('1' => _t('开启'), '0' => _t('关闭')),
        '1',
        _t('代码高亮'),
        _t('开启后为 Markdown 代码块加载 Highlight.js。')
    );
    $form->addInput($enableCodeHighlight);

    $enableMermaid = new \Typecho\Widget\Helper\Form\Element\Radio(
        'enableMermaid',
        array('1' => _t('开启'), '0' => _t('关闭')),
        '0',
        _t('Mermaid 流程图'),
        _t('默认关闭。开启后仅在正文包含 Mermaid 代码块时加载渲染库。')
    );
    $form->addInput($enableMermaid);

    $useVendorCdn = new \Typecho\Widget\Helper\Form\Element\Radio(
        'useVendorCdn',
        array('1' => _t('开启'), '0' => _t('关闭')),
        '0',
        _t('Vendor CDN'),
        _t('开启后 Lenis、Highlight.js 和 Mermaid 使用固定版本的 jsDelivr 公共资源。')
    );
    $form->addInput($useVendorCdn);

    $socialLinks = new \Typecho\Widget\Helper\Form\Element\Textarea(
        'socialLinks', null,
        "Typecho|https://typecho.org",
        _t('社交链接'),
        _t('每行一个，格式为 名称|URL。留空则不显示。')
    );
    $form->addInput($socialLinks);

    if (defined('__TYPECHO_ADMIN__') && __TYPECHO_ADMIN__) {
        themeSettingsAddControls($form);
        require_once __DIR__ . '/function/update-admin.php';
        themeUpdateAddPanel($form);
    }
}

function themeConfigHandle(array $settings, bool $isInit): void
{
    require_once __DIR__ . '/function/settings.php';
    if ($isInit) {
        themeSettingsWrite('active', array_replace($settings, themeSettingsRead('last')));
        return;
    }

    if (array_key_exists('theme_update_action', $_POST)) {
        require_once __DIR__ . '/function/update-admin.php';
        themeUpdateHandleRequest($_POST['theme_update_action']);
        return;
    }
    $action = themeSettingsRequestAction();
    if ($action !== null) {
        themeSettingsHandleManual($action);
        return;
    }

    themeSettingsSave($settings);
}

function themePageFields($layout)
{
    tamshenPageLinksFields($layout);
}

function themeFields($layout)
{
    $views = new \Typecho\Widget\Helper\Form\Element\Number(
        'views',
        null,
        0,
        _t('浏览量'),
        _t('文章浏览次数，由主题自动更新，也可以手动修正。')
    );
    $views->input->setAttribute('min', 0);
    $views->input->setAttribute('step', 1);
    $views->input->setAttribute('inputmode', 'numeric');
    tamshenPrepareAdminField($views);
    $layout->addItem($views);

    $likes = new \Typecho\Widget\Helper\Form\Element\Number(
        'theme_likes', null, 0, _t('点赞数'),
        _t('文章点赞次数，由访客点赞自动更新，也可以手动修正。')
    );
    $likes->input->setAttribute('min', 0);
    $likes->input->setAttribute('step', 1);
    $likes->input->setAttribute('inputmode', 'numeric');
    tamshenPrepareAdminField($likes);
    $layout->addItem($likes);
}
