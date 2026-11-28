<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function tamshenLinksJsonValue($value): string
{
    if (is_array($value)) {
        $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return $json === false ? '' : $json;
    }
    return is_scalar($value) ? (string) $value : '';
}

function tamshenPageLinksFields($layout): void
{
    $links = new \Typecho\Widget\Helper\Form\Element\Textarea(
        'linksJson', null, '', _t('友情链接'),
        _t('选择“友情链接”模板后可逐项编辑。名称和网址必填；简介、图片选填。数据仍保存为 linksJson JSON 数组。')
    );
    $links->input->setAttribute('data-links-json', '1');
    $links->input->setAttribute('rows', '8');

    // Typecho 的默认字段会从已发布内容回填，必须改用当前修订版的原始值。
    // 读取原始字段也能保留 JSON 类型字段中无法解码的内容，而不是悄悄转成空值。
    $page = \Widget\Contents\Page\Edit::alloc();
    $sourceCid = (int) ($page->draft['cid'] ?? $page->cid);
    if ($sourceCid > 0) {
        $db = \Typecho\Db::get();
        $row = $db->fetchRow($db->select()->from('table.fields')
            ->where('cid = ?', $sourceCid)->where('name = ?', 'linksJson')->limit(1));
        $values = $page->fields;
        if ($row) {
            $values['linksJson'] = (string) $row[($row['type'] === 'json' ? 'str' : $row['type']) . '_value'];
        } else {
            unset($values['linksJson']);
        }
    }

    // 与参考主题一致：后台只注入编辑器的局部规则，不加载前台全局样式。
    $css = file_get_contents(dirname(__DIR__) . '/static/css/style.css');
    if ($css !== false && preg_match('~/\* links-editor:start \*/(.*?)/\* links-editor:end \*/~s', $css, $match)) {
        $style = new \Typecho\Widget\Helper\Layout('style');
        $links->container->addItem($style->html($match[1]));
    }
    $file = is_file(dirname(__DIR__) . '/static/js/theme.min.js') ? 'static/js/theme.min.js' : 'static/js/theme.js';
    $url = \Typecho\Common::url($file, \Widget\Options::alloc()->themeUrl)
        . '?v=' . filemtime(dirname(__DIR__) . '/' . $file);
    $script = new \Typecho\Widget\Helper\Layout('script', array(
        'defer' => 'defer',
        'data-links-editor' => '1',
        'src' => htmlspecialchars($url, ENT_QUOTES, 'UTF-8')
    ));
    $links->container->addItem($script->html(' '));
    $layout->addItem($links);
}
