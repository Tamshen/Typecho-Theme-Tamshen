<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function tamshenPrepareAdminField(\Typecho\Widget\Helper\Form\Element $field): void
{
    // 默认 field-value 是横向 flex；把输入和说明放入同一控制列，避免说明的负边距压住输入框。
    $control = new \Typecho\Widget\Helper\Layout('div', array('class' => 'tamshen-field-control'));
    $items = $field->container->getItems();
    array_shift($items); // 保留 Typecho 的原生标签及其 for 属性。
    foreach ($items as $item) {
        $field->container->removeItem($item);
        if ($item->getAttribute('class') === 'description') {
            $hintId = $field->input->getAttribute('id') . '-hint';
            $item->setAttribute('id', $hintId);
            $field->input->setAttribute('aria-describedby', $hintId);
        }
        $control->addItem($item);
    }
    $field->label->setAttribute('class', 'tamshen-field-label');
    $field->container->addItem($control);

    $css = file_get_contents(dirname(__DIR__) . '/static/css/style.css');
    if ($css !== false && preg_match('~/\* admin-fields:start \*/(.*?)/\* admin-fields:end \*/~s', $css, $match)) {
        $style = new \Typecho\Widget\Helper\Layout('style');
        $control->addItem($style->html($match[1]));
    }
}
