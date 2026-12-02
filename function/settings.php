<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function themeSettingsFilter(array $settings): array
{
    $keys = array(
        'logoUrl', 'homeKicker', 'homeIntroTitle', 'defaultCover', 'footerSince',
        'showThemeCredit', 'enableCodeHighlight', 'enableMermaid', 'useVendorCdn', 'socialLinks'
    );
    return array_filter(array_intersect_key($settings, array_flip($keys)), static function ($value) {
        return is_scalar($value) || $value === null;
    });
}

function themeSettingsOptionName(string $slot): string
{
    $theme = basename(dirname(__DIR__));
    if ($slot === 'active') return 'theme:' . $theme;

    // Separate from the row Typecho deletes on theme switch; respect options.name VARCHAR(32).
    return 'theme_' . $slot . ':' . substr(hash('sha256', $theme), 0, 20);
}

function themeSettingsOptionRow(string $name): ?array
{
    $db = \Typecho\Db::get();
    return $db->fetchRow($db->select('value')->from('table.options')
        ->where('name = ?', $name)->where('user = ?', 0));
}

function themeSettingsRead(string $slot): array
{
    $row = themeSettingsOptionRow(themeSettingsOptionName($slot));
    $settings = json_decode($row['value'] ?? '', true);
    return is_array($settings) ? themeSettingsFilter($settings) : array();
}

function themeSettingsWrite(string $slot, array $settings): void
{
    $db = \Typecho\Db::get();
    $name = themeSettingsOptionName($slot);
    $value = json_encode(themeSettingsFilter($settings), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

    if (themeSettingsOptionRow($name) === null) {
        $db->query($db->insert('table.options')->rows(array('name' => $name, 'value' => $value, 'user' => 0)));
        return;
    }
    $db->query($db->update('table.options')->rows(array('value' => $value))
        ->where('name = ?', $name)->where('user = ?', 0));
}

function themeSettingsSave(array $settings): void
{
    themeSettingsWrite('active', $settings);
    themeSettingsWrite('last', $settings);
}

function themeSettingsRequestAction(): ?string
{
    if (!\Typecho\Request::getInstance()->isPost()) return null;
    foreach (array('backup', 'restore') as $action) {
        if (is_string($_POST['theme_config_' . $action] ?? null)) return $action;
    }
    return null;
}

function themeSettingsAddControls(\Typecho\Widget\Helper\Form $form): void
{
    $panel = new \Typecho\Widget\Helper\Layout('ul', array('class' => 'typecho-option'));
    // Keep implicit Enter submissions on the normal save path instead of triggering a backup.
    $html = '<li><button type="submit" hidden>保存设置</button><label class="typecho-label">主题配置备份</label>'
        . '<p class="description">保存设置后会自动保留一份，切回本主题时自动恢复。手动备份只复制已保存的设置，再次备份才会替换它。</p>'
        . '<input class="btn" type="submit" name="theme_config_backup" value="备份当前配置" formnovalidate> '
        . '<input class="btn" type="submit" name="theme_config_restore" value="恢复手动备份" formnovalidate'
        . ' onclick="return confirm(\'确定用手动备份覆盖当前主题设置吗？\')">';
    $form->addItem($panel->html($html . '</li>'));
}

function themeSettingsHandleManual(string $action): void
{
    // Only called from Typecho's protected theme config POST handler.
    $current = themeSettingsRead('active');
    if ($action === 'backup') {
        if (!$current) throw new \Typecho\Widget\Exception(_t('没有已保存的主题配置，请先保存设置。'));
        themeSettingsWrite('keep', $current);
        $message = _t('已手动备份当前主题配置。');
    } else {
        $backup = themeSettingsRead('keep');
        if (!$backup) throw new \Typecho\Widget\Exception(_t('没有已保存的手动备份。'));
        themeSettingsSave(array_replace($current, $backup));
        $message = _t('已恢复手动备份。');
    }

    \Widget\Notice::alloc()->set($message, 'success');
    $request = \Typecho\Request::getInstance();
    $response = new \Typecho\Widget\Response($request, \Typecho\Response::getInstance());
    $response->redirect(\Typecho\Common::url('options-theme.php', \Widget\Options::alloc()->adminUrl));
}
