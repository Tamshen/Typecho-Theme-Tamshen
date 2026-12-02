(function () {
    'use strict';

    // Loaded by themePageFields only: enhance the real Typecho field, not a second copy.
    if (document.currentScript && document.currentScript.hasAttribute('data-links-editor')) {
        var linksInput = document.querySelector('[data-links-json]');
        var linksTemplate = document.querySelector('select[name="template"]');
        if (!linksInput || !linksTemplate) return;
        var linksField = linksInput.closest('li.field');
        var linksForm = linksInput.closest('form');
        if (!linksField || !linksForm) return;
        linksField.classList.add('tamshen-links-field');
        var linksEditor = document.createElement('div');
        linksEditor.className = 'tamshen-links-editor';
        var linksToolbar = document.createElement('div');
        linksToolbar.className = 'tamshen-links-toolbar';
        var linksCount = document.createElement('span');
        linksCount.className = 'tamshen-links-count';
        linksCount.setAttribute('aria-live', 'polite');
        var linksActions = document.createElement('div');
        linksActions.className = 'tamshen-links-actions';
        function linksButton(label) {
            var button = document.createElement('button');
            button.type = 'button';
            // Native admin treats every .btn-xs here as “delete this custom field”.
            button.className = 'btn';
            button.textContent = label;
            return button;
        }
        var linksAdd = linksButton('添加链接');
        var linksToggle = linksButton('编辑原始 JSON');
        linksInput.id = linksInput.id || 'tamshen-links-json';
        linksToggle.setAttribute('aria-controls', linksInput.id);
        var linksRows = document.createElement('div');
        linksRows.className = 'tamshen-links-rows';
        var linksError = document.createElement('p');
        linksError.className = 'tamshen-links-error';
        linksError.setAttribute('role', 'alert');
        linksError.hidden = true;
        linksActions.appendChild(linksAdd);
        linksActions.appendChild(linksToggle);
        linksToolbar.appendChild(linksCount);
        linksToolbar.appendChild(linksActions);
        linksEditor.appendChild(linksToolbar);
        linksEditor.appendChild(linksError);
        linksEditor.appendChild(linksRows);
        linksInput.before(linksEditor);
        var linkItems = [];
        var expandedLinkItems = new Set();
        var linksRawMode = false;
        var linksControlId = 0;
        var linkKeys = ['name', 'url', 'description', 'image'];

        function parseLinkItems(value) {
            var parsed;
            try { parsed = value.trim() ? JSON.parse(value) : []; }
            catch (error) { throw new Error('JSON 格式有误。原始内容已保留，请修正后重新解析。'); }
            if (!Array.isArray(parsed) || parsed.some(function (item) {
                return !item || typeof item !== 'object' || Array.isArray(item) || linkKeys.some(function (key) {
                    return item[key] != null && typeof item[key] !== 'string';
                });
            })) throw new Error('请使用链接对象组成的 JSON 数组，名称、网址、简介和图片须为文字。原始内容已保留。');
            return parsed;
        }
        function isLinkUrl(value) {
            if (/[\r\n\t]/.test(value.trim())) return false;
            try {
                var url = new URL(value.trim());
                return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
            } catch (error) { return false; }
        }
        function linksActive() { return linksTemplate.value === 'page-links.php'; }
        function markLinksChanged() {
            // Typecho's native write event enables autosave and the unsaved-change prompt.
            linksForm.dispatchEvent(new Event('write', { bubbles: true }));
        }
        function syncLinks() {
            linksInput.value = JSON.stringify(linkItems);
            linksInput.dispatchEvent(new Event('change', { bubbles: true }));
            markLinksChanged();
        }
        function validateLinksRaw() {
            var message = '';
            if (linksActive() && linksRawMode) {
                try {
                    var items = parseLinkItems(linksInput.value);
                    items.forEach(function (item, index) {
                        if (!(item.name || '').trim() || !isLinkUrl(item.url || '')
                            || ((item.image || '').trim() && !isLinkUrl(item.image))) {
                            throw new Error('第 ' + (index + 1) + ' 条链接需要名称和完整的 HTTP/HTTPS 网址，图片地址也须为 HTTP/HTTPS。');
                        }
                    });
                } catch (error) { message = error.message; }
            }
            linksInput.setCustomValidity(message);
            linksError.textContent = message;
            linksError.hidden = message === '';
            return message === '';
        }
        function syncLinksTemplate() {
            var active = linksActive();
            linksField.hidden = !active;
            // Omitted fields are deleted by Typecho: preserve nonempty data on template switches.
            linksInput.disabled = !active && linksInput.value.trim() === '';
            linksEditor.querySelectorAll('input, textarea').forEach(function (control) { control.disabled = !active || linksRawMode; });
            validateLinksRaw();
        }
        function setLinksRawMode(rawMode) {
            linksRawMode = rawMode;
            linksInput.hidden = !rawMode;
            linksRows.hidden = rawMode;
            linksAdd.hidden = rawMode;
            linksToggle.textContent = rawMode ? '解析为可视化表单' : '编辑原始 JSON';
            linksToggle.setAttribute('aria-expanded', String(rawMode));
            linksCount.textContent = rawMode ? '原始 JSON 编辑' : linkItems.length + ' 个链接';
            syncLinksTemplate();
        }
        function renderLinkRows(focusIndex, focusField) {
            linksRows.textContent = '';
            linksCount.textContent = linkItems.length + ' 个链接';
            if (!linkItems.length) {
                var empty = document.createElement('p');
                empty.className = 'tamshen-links-empty';
                empty.textContent = '还没有友情链接，点击“添加链接”开始。';
                linksRows.appendChild(empty);
            }
            linkItems.forEach(function (item, index) {
                var row = document.createElement('section');
                row.className = 'tamshen-link-row';
                var details = document.createElement('details');
                details.className = 'tamshen-link-details';
                details.open = expandedLinkItems.has(item);
                details.addEventListener('toggle', function () {
                    if (details.open) expandedLinkItems.add(item);
                    else expandedLinkItems.delete(item);
                });
                var heading = document.createElement('summary');
                heading.className = 'tamshen-link-heading';
                var label = document.createElement('span');
                label.className = 'tamshen-link-label';
                var title = document.createElement('strong');
                title.id = 'tamshen-link-' + (++linksControlId);
                row.setAttribute('aria-labelledby', title.id);
                var address = document.createElement('small');
                function updateLinkSummary() {
                    title.textContent = (index + 1) + '. ' + ((item.name || '').trim() || '未命名链接');
                    address.textContent = (item.url || '').trim() || '未填写网址';
                }
                updateLinkSummary();
                label.appendChild(title);
                label.appendChild(address);
                heading.appendChild(label);
                details.appendChild(heading);
                row.appendChild(details);
                var actions = document.createElement('div');
                actions.className = 'tamshen-link-actions';
                function moveLink(delta) {
                    var target = index + delta;
                    linkItems.splice(target, 0, linkItems.splice(index, 1)[0]);
                    syncLinks();
                    renderLinkRows(target);
                }
                var up = linksButton('上移');
                up.disabled = index === 0;
                up.setAttribute('aria-label', '上移第 ' + (index + 1) + ' 条链接');
                up.addEventListener('click', function () { moveLink(-1); });
                var down = linksButton('下移');
                down.disabled = index === linkItems.length - 1;
                down.setAttribute('aria-label', '下移第 ' + (index + 1) + ' 条链接');
                down.addEventListener('click', function () { moveLink(1); });
                var remove = linksButton('移除');
                remove.setAttribute('aria-label', '移除第 ' + (index + 1) + ' 条链接');
                remove.addEventListener('click', function () {
                    if (linkKeys.some(function (key) { return (item[key] || '').trim() !== ''; })
                        && !window.confirm('移除这条友情链接？保存页面后生效。')) return;
                    linkItems.splice(index, 1);
                    syncLinks();
                    renderLinkRows(Math.min(index, linkItems.length - 1));
                    if (!linkItems.length) linksAdd.focus();
                });
                [up, down, remove].forEach(function (button) { actions.appendChild(button); });
                row.appendChild(actions);
                var fields = document.createElement('div');
                fields.className = 'tamshen-link-fields';
                [['name', '名称（必填）'], ['url', '网址（必填）'], ['description', '简介（选填）'], ['image', '图片地址（选填）']].forEach(function (field) {
                    var key = field[0];
                    var label = document.createElement('label');
                    var caption = document.createElement('span');
                    caption.textContent = field[1];
                    var multiline = key === 'description' || key === 'image';
                    var input = document.createElement(multiline ? 'textarea' : 'input');
                    if (multiline) input.rows = 3;
                    input.id = title.id + '-' + key;
                    input.setAttribute('data-link-property', key);
                    label.htmlFor = input.id;
                    input.value = item[key] || '';
                    input.disabled = !linksActive() || linksRawMode;
                    input.required = key === 'name' || key === 'url';
                    if (key === 'url' || key === 'image') {
                        if (key === 'url') input.type = 'url';
                        else input.inputMode = 'url';
                        input.placeholder = 'https://';
                    } else if (key === 'name') input.type = 'text';
                    function validateControl() {
                        var message = '';
                        if (key === 'name' && !input.value.trim()) message = '请填写链接名称。';
                        if ((key === 'url' && !isLinkUrl(input.value))
                            || (key === 'image' && input.value.trim() && !isLinkUrl(input.value))) {
                            message = '请填写完整的 HTTP 或 HTTPS 地址。';
                        }
                        input.setCustomValidity(message);
                    }
                    validateControl();
                    input.addEventListener('invalid', function () {
                        details.open = true;
                        expandedLinkItems.add(item);
                    });
                    input.addEventListener('input', function () {
                        item[key] = input.value;
                        if (key === 'name' || key === 'url') updateLinkSummary();
                        validateControl();
                        syncLinks();
                    });
                    label.appendChild(caption);
                    label.appendChild(input);
                    fields.appendChild(label);
                });
                details.appendChild(fields);
                linksRows.appendChild(row);
            });
            if (focusIndex != null && focusIndex >= 0 && linksRows.children[focusIndex]) {
                var focusedRow = linksRows.children[focusIndex];
                if (focusField) {
                    focusedRow.querySelector('details').open = true;
                    expandedLinkItems.add(linkItems[focusIndex]);
                    focusedRow.querySelector('input').focus();
                } else focusedRow.querySelector('summary').focus();
            }
        }
        linksAdd.addEventListener('click', function () {
            linkItems.push({ name: '', url: '', description: '', image: '' });
            syncLinks();
            renderLinkRows(linkItems.length - 1, true);
        });
        linksToggle.addEventListener('click', function () {
            if (!linksRawMode) {
                setLinksRawMode(true);
                linksInput.focus();
                return;
            }
            try {
                linkItems = parseLinkItems(linksInput.value);
                renderLinkRows();
                setLinksRawMode(false);
            } catch (error) {
                linksError.textContent = error.message;
                linksError.hidden = false;
                linksInput.focus();
            }
        });
        linksInput.addEventListener('input', function () {
            validateLinksRaw();
            markLinksChanged();
        });
        linksForm.addEventListener('submit', function (event) {
            if (linksActive() && linksRawMode && !validateLinksRaw()) {
                event.preventDefault();
                linksInput.reportValidity();
            }
        });
        linksTemplate.addEventListener('change', syncLinksTemplate);
        try {
            linkItems = parseLinkItems(linksInput.value);
            renderLinkRows();
            setLinksRawMode(false);
        } catch (error) {
            setLinksRawMode(true);
        }
        return;
    }

    if (window.console && window.console.info) {
        window.console.info('TAMSHEN Theme - Design by TAMSHEN - https://github.com/Tamshen');
    }

    var themeScript = document.currentScript;
    var pageLoader = document.querySelector('[data-page-loader]');
    var pageLoaderDismissPending = false;

    function dismissPageLoader() {
        if (!pageLoader || pageLoaderDismissPending || pageLoader.classList.contains('leaving')) return;
        pageLoaderDismissPending = true;
        var now = window.performance ? window.performance.now() : Date.now();
        var startedAt = window.__pageLoaderStartedAt || now;
        var internalNavigation = document.documentElement.classList.contains('internal-navigation');
        var delay = internalNavigation ? 0 : Math.max(0, 360 - (now - startedAt));
        window.setTimeout(function () {
            document.body.classList.add('page-visible');
            pageLoader.classList.add('leaving');
            window.setTimeout(function () {
                document.body.classList.remove('page-entering', 'page-visible');
            }, 420);
        }, delay);
    }

    if (document.readyState !== 'loading') {
        dismissPageLoader();
    } else {
        document.addEventListener('DOMContentLoaded', dismissPageLoader, { once: true });
    }
    window.setTimeout(dismissPageLoader, 1000);

    document.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        var link = event.target.closest('a[href]');
        if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
        var href = link.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) return;
        var destination;
        try {
            destination = new URL(link.href, window.location.href);
        } catch (error) {
            return;
        }
        if (destination.origin !== window.location.origin) return;
        if (destination.pathname === window.location.pathname
            && destination.search === window.location.search
            && destination.hash) return;
        try {
            window.sessionStorage.setItem('themeInternalNavigation', '1');
        } catch (error) {}
    });

    var useVendorCdn = themeScript && themeScript.getAttribute('data-use-vendor-cdn') === '1';
    var codeHighlightEnabled = themeScript && themeScript.getAttribute('data-enable-code-highlight') === '1';
    var mermaidEnabled = themeScript && themeScript.getAttribute('data-enable-mermaid') === '1';
    var vendorUrls = {
        lenis: useVendorCdn ? 'https://cdn.jsdelivr.net/npm/lenis@1.3.25/dist/lenis.min.js' : themeScript.getAttribute('data-lenis-local'),
        lenisFallback: useVendorCdn ? themeScript.getAttribute('data-lenis-local') : '',
        lenisCss: useVendorCdn ? 'https://cdn.jsdelivr.net/npm/lenis@1.3.25/dist/lenis.css' : themeScript.getAttribute('data-lenis-css-local'),
        lenisCssFallback: useVendorCdn ? themeScript.getAttribute('data-lenis-css-local') : '',
        highlight: useVendorCdn ? 'https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1/highlight.min.js' : themeScript.getAttribute('data-highlight-local'),
        highlightFallback: useVendorCdn ? themeScript.getAttribute('data-highlight-local') : '',
        mermaid: useVendorCdn ? 'https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.min.js' : themeScript.getAttribute('data-mermaid-local'),
        mermaidFallback: useVendorCdn ? themeScript.getAttribute('data-mermaid-local') : ''
    };

    function loadOptionalScript(source, fallback, callback) {
        var completed = false;
        var fallbackStarted = false;
        var timeoutId = null;

        function complete() {
            if (completed) return;
            completed = true;
            if (timeoutId) window.clearTimeout(timeoutId);
            callback();
        }

        function load(url, isFallback) {
            if (!url || (isFallback && fallbackStarted)) return;
            if (isFallback) fallbackStarted = true;
            var script = document.createElement('script');
            script.src = url;
            script.async = true;
            script.onload = complete;
            script.onerror = function () {
                if (!isFallback && fallback) load(fallback, true);
            };
            document.head.appendChild(script);
        }

        load(source, false);
        if (fallback) timeoutId = window.setTimeout(function () { load(fallback, true); }, 2500);
    }

    function loadOptionalStylesheet(source, fallback) {
        var completed = false;
        var fallbackStarted = false;
        var timeoutId = null;
        function load(url, isFallback) {
            if (!url || (isFallback && fallbackStarted)) return;
            if (isFallback) fallbackStarted = true;
            var link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            link.onload = function () {
                if (completed) return;
                completed = true;
                if (timeoutId) window.clearTimeout(timeoutId);
            };
            link.onerror = function () { if (!isFallback && fallback) load(fallback, true); };
            document.head.appendChild(link);
        }
        load(source, false);
        if (fallback) timeoutId = window.setTimeout(function () { load(fallback, true); }, 2500);
    }

    var toggle = document.querySelector('.menu-toggle');
    var nav = document.querySelector('.primary-nav');
    var siteMenu = document.querySelector('.site-menu');
    var menuBackdrop = document.querySelector('.menu-backdrop');
    var searchTrigger = document.querySelector('.search-trigger');
    var searchPanel = document.querySelector('.search-panel');
    var topButton = document.querySelector('.back-to-top');
    var commentsButton = document.querySelector('.jump-to-comments');
    var progress = document.querySelector('.reading-progress span');
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var lenis = null;
    var adminEditLink = document.querySelector('[data-admin-edit]');
    var adminEditor = document.querySelector('[data-admin-editor]');

    document.querySelectorAll('.archive-layout').forEach(function (layout) {
        if (!layout.querySelector('.site-sidebar')) layout.classList.add('no-sidebar');
    });

    loadOptionalStylesheet(vendorUrls.lenisCss, vendorUrls.lenisCssFallback);
    loadOptionalScript(vendorUrls.lenis, vendorUrls.lenisFallback, function () {
        if (!lenis && window.Lenis && !reducedMotion.matches) {
            lenis = new window.Lenis({ autoRaf: true });
            if (adminEditor && adminEditor.open) lenis.stop();
        }
    });

    // Same pattern as the Chen theme: lazy iframe, retained while the dialog is closed.
    if (adminEditLink && adminEditor && typeof adminEditor.showModal === 'function'
        && adminEditLink.origin === window.location.origin) {
        var adminFrame = null;
        var adminLoadTimer;
        var adminEditorBody = adminEditor.querySelector('[data-admin-editor-body]');
        var adminEditorStatus = adminEditor.querySelector('[data-admin-editor-status]');

        function closeAdminEditor() {
            adminEditor.close();
        }

        adminEditLink.addEventListener('click', function (event) {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (adminEditor.open) return;
            if (toggle && toggle.getAttribute('aria-expanded') === 'true') toggle.click();
            if (searchPanel && !searchPanel.hidden) searchPanel.querySelector('.search-close').click();
            adminEditor.showModal();
            document.body.classList.add('admin-editor-open');
            if (lenis) lenis.stop();

            if (!adminFrame) {
                adminEditorStatus.hidden = false;
                adminFrame = document.createElement('iframe');
                adminFrame.className = 'admin-editor-frame';
                adminFrame.title = 'Typecho ' + document.getElementById('admin-editor-title').textContent;
                adminFrame.addEventListener('load', function () {
                    window.clearTimeout(adminLoadTimer);
                    adminEditorStatus.hidden = true;
                    // Keyboard events inside an iframe do not bubble to the parent page.
                    try {
                        adminFrame.contentDocument.addEventListener('keydown', function (frameEvent) {
                            if (frameEvent.key === 'Escape' && !frameEvent.defaultPrevented) {
                                frameEvent.preventDefault();
                                closeAdminEditor();
                            }
                        });
                    } catch (error) {
                        // A redirected cross-origin page can still use the external-open fallback.
                    }
                });
                adminFrame.src = adminEditLink.href;
                adminEditorBody.appendChild(adminFrame);
                adminLoadTimer = window.setTimeout(function () {
                    adminEditorStatus.textContent = '编辑器加载较慢，可点击“新窗口打开”进入后台。';
                }, 15000);
            }
        });
        adminEditor.querySelector('[data-admin-editor-close]').addEventListener('click', closeAdminEditor);
        adminEditor.addEventListener('close', function () {
            document.body.classList.remove('admin-editor-open');
            if (lenis) lenis.start();
            adminEditLink.focus();
        });
        adminEditor.querySelector('[data-admin-editor-refresh]').addEventListener('click', function () {
            if (window.confirm('请先在编辑器中保存修改。刷新会重新加载当前页面，未保存的修改会丢失。确定刷新预览吗？')) {
                window.location.reload();
            }
        });
    }

    function getScrollOffset() {
        return parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 88;
    }

    function scrollToTarget(target, block) {
        if (lenis) {
            var targetTop = target.getBoundingClientRect().top + window.scrollY;
            var offset = block === 'center'
                ? Math.min(0, (window.innerHeight - target.offsetHeight) / -2)
                : -getScrollOffset();
            lenis.scrollTo(targetTop, { offset: offset });
            return;
        }
        target.scrollIntoView({
            behavior: reducedMotion.matches ? 'auto' : 'smooth',
            block: block || 'start'
        });
    }

    document.addEventListener('click', function (event) {
        if (event.defaultPrevented) return;
        var link = event.target.closest('a[href^="#"]');
        if (!link) return;
        var hash = link.getAttribute('href');
        if (!hash || hash === '#') return;
        var target;
        try {
            target = document.getElementById(decodeURIComponent(hash.slice(1)));
        } catch (error) {
            return;
        }
        if (!target) return;
        event.preventDefault();
        scrollToTarget(target, 'start');
        if (window.history && window.history.pushState) {
            window.history.pushState(null, '', hash);
        }
    });

    var likeForm = document.querySelector('[data-post-like]');
    if (likeForm && window.fetch && window.AbortController) {
        var likeButton = likeForm.querySelector('button');
        var likeFeedback = document.querySelector('[data-like-feedback]');
        var likeBusy = false;
        likeForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (likeBusy || likeButton.disabled) return;
            likeBusy = true;
            likeButton.disabled = true;
            likeButton.setAttribute('aria-busy', 'true');
            likeFeedback.textContent = '';
            likeFeedback.classList.add('visually-hidden');
            var controller = new AbortController();
            var timeout = window.setTimeout(function () { controller.abort(); }, 12000);
            fetch(likeForm.action, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                body: new FormData(likeForm),
                signal: controller.signal,
                cache: 'no-store'
            }).then(function (response) {
                return response.json().then(function (result) {
                    if (!response.ok || !result.success) {
                        throw new Error(result.message || '点赞暂未完成，请稍后重试。');
                    }
                    if (!Number.isSafeInteger(result.count) || result.count < 0 || result.liked !== true) {
                        throw new Error('未能确认点赞结果，请重试。');
                    }
                    likeForm.querySelector('[data-like-count]').textContent = result.count.toLocaleString('en-US');
                    likeForm.querySelector('[data-like-label]').textContent = '已赞';
                    likeButton.setAttribute('aria-pressed', 'true');
                    likeFeedback.textContent = '点赞成功，共 ' + result.count.toLocaleString('en-US') + ' 赞。';
                });
            }).catch(function (error) {
                likeButton.disabled = false;
                likeFeedback.classList.remove('visually-hidden');
                likeFeedback.textContent = error.name === 'AbortError'
                    ? '网络响应较慢，请刷新页面确认后重试。'
                    : (error.message && error.message.indexOf('。') !== -1
                        ? error.message : '连接失败，请检查网络后重试。');
            }).finally(function () {
                window.clearTimeout(timeout);
                likeBusy = false;
                likeButton.removeAttribute('aria-busy');
            });
        });
    }

    var pendingCovers = Array.prototype.slice.call(document.querySelectorAll('.card-image.has-cover'));
    var coverDesktop = window.matchMedia('(min-width: 769px)');
    var coverObserver = null;

    function loadCardCover(card) {
        var cover = card.querySelector('.card-cover[data-src]');
        if (!cover) return;
        var url = cover.getAttribute('data-src');
        var settled = false;
        var decoding = false;
        var immediatelyAvailable = false;

        function keepPlaceholder() {
            if (settled) return;
            settled = true;
            cover.hidden = true;
            card.classList.remove('has-cover', 'cover-pending');
            card.classList.add('is-placeholder', 'cover-error');
        }
        function revealCover() {
            if (settled) return;
            settled = true;
            // Timing information is exposed for same-origin images; opaque external timing
            // must not be mistaken for a cache hit merely because transferSize is zero.
            var timing = window.performance && window.performance.getEntriesByName
                ? window.performance.getEntriesByName(cover.currentSrc || cover.src).slice(-1)[0] : null;
            var cached = immediatelyAvailable || (timing && timing.transferSize === 0 && timing.decodedBodySize > 0);
            if (cached) cover.classList.add('is-cached');
            cover.classList.add('is-loaded');
            card.classList.add('cover-ready');
            card.classList.remove('cover-pending');
        }
        function decodeCover() {
            if (decoding || settled) return;
            decoding = true;
            if (typeof cover.decode === 'function') {
                cover.decode().then(revealCover, function () {
                    if (cover.naturalWidth > 0) revealCover();
                    else keepPlaceholder();
                });
            } else revealCover();
        }
        cover.addEventListener('load', decodeCover, { once: true });
        cover.addEventListener('error', keepPlaceholder, { once: true });
        cover.removeAttribute('data-src');
        if (!url) {
            keepPlaceholder();
            return;
        }
        cover.src = url; // Reuse normal HTTP image caching, without storing image blobs in localStorage.
        immediatelyAvailable = cover.complete && cover.naturalWidth > 0;
        if (immediatelyAvailable) decodeCover();
    }

    if ('IntersectionObserver' in window) {
        coverObserver = new IntersectionObserver(function (entries) {
            if (!coverDesktop.matches) return;
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                coverObserver.unobserve(entry.target);
                loadCardCover(entry.target);
            });
        }, { rootMargin: '240px 0px' });
    }
    function observeCardCovers() {
        pendingCovers.forEach(function (card) {
            if (card.classList.contains('cover-error')) return;
            // Preserve the existing text-only mobile design without destroying the image URL.
            card.classList.toggle('is-placeholder', !coverDesktop.matches);
            if (!coverDesktop.matches) {
                if (coverObserver) coverObserver.unobserve(card);
            } else if (card.querySelector('.card-cover[data-src]')) {
                if (coverObserver) coverObserver.observe(card);
                else loadCardCover(card);
            }
        });
    }
    observeCardCovers();
    if (coverDesktop.addEventListener) coverDesktop.addEventListener('change', observeCardCovers);
    else coverDesktop.addListener(observeCardCovers);

    if (toggle && nav) {
        function setMenu(open, restoreFocus) {
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
            nav.classList.toggle('open', open);
            document.body.classList.toggle('menu-open', open);
            if (lenis) {
                if (open) lenis.stop();
                else lenis.start();
            }
            if (!open && restoreFocus) toggle.focus();
        }

        toggle.addEventListener('click', function () {
            setMenu(toggle.getAttribute('aria-expanded') !== 'true', false);
        });
        if (menuBackdrop) menuBackdrop.addEventListener('click', function () { setMenu(false, false); });
        nav.addEventListener('click', function (event) {
            if (event.target.closest('a')) setMenu(false, false);
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setMenu(false, true);
        });
        window.addEventListener('resize', function () {
            if (window.innerWidth > 768 && toggle.getAttribute('aria-expanded') === 'true') setMenu(false, false);
        });
    }

    if (siteMenu) {
        function updateMenuState() { siteMenu.classList.toggle('is-scrolled', window.scrollY > 8); }
        updateMenuState();
        window.addEventListener('scroll', updateMenuState, { passive: true });
    }

    if (searchTrigger && searchPanel) {
        var searchInput = searchPanel.querySelector('input[type="search"]');
        var searchClose = searchPanel.querySelector('.search-close');
        var searchBackdrop = searchPanel.querySelector('.search-backdrop');

        function setSearch(open) {
            searchPanel.hidden = !open;
            searchTrigger.setAttribute('aria-expanded', String(open));
            document.body.classList.toggle('search-open', open);
            if (lenis) {
                if (open) lenis.stop();
                else lenis.start();
            }
            if (open) window.setTimeout(function () { searchInput.focus(); }, 30);
            else searchTrigger.focus();
        }

        searchTrigger.addEventListener('click', function () { setSearch(true); });
        searchClose.addEventListener('click', function () { setSearch(false); });
        searchBackdrop.addEventListener('click', function () { setSearch(false); });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !searchPanel.hidden) setSearch(false);
        });
    }

    document.querySelectorAll('.pagination').forEach(function (pagination) {
        var totalPages = parseInt(pagination.getAttribute('data-total-pages'), 10) || 1;
        if (totalPages < 2) return;

        function pageUrl(page) {
            var links = Array.prototype.slice.call(pagination.querySelectorAll('li a')).filter(function (link) {
                return /^\d+$/.test(link.textContent.trim());
            });
            var source = null;
            links.some(function (link) {
                if (parseInt(link.textContent, 10) > 1) {
                    source = link;
                    return true;
                }
                return false;
            });
            if (!source) return '';

            var sourcePage = parseInt(source.textContent, 10);
            var url = new URL(source.href, window.location.href);
            var matchedParameter = false;
            url.searchParams.forEach(function (value, key) {
                if (parseInt(value, 10) === sourcePage && String(sourcePage) === value) {
                    url.searchParams.set(key, String(page));
                    matchedParameter = true;
                }
            });
            if (matchedParameter) return url.href;
            if (/\/page\/\d+(?=\/|$)/.test(url.pathname)) {
                url.pathname = url.pathname.replace(/\/page\/\d+(?=\/|$)/, '/page/' + page);
                return url.href;
            }
            var segment = new RegExp('/' + sourcePage + '(?=/|$)');
            if (segment.test(url.pathname)) {
                url.pathname = url.pathname.replace(segment, '/' + page);
                return url.href;
            }
            return '';
        }

        pagination.querySelectorAll('li > span').forEach(function (split) {
            if (split.textContent.trim() !== '...') return;
            var item = split.parentElement;
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'pagination-jump-button';
            button.textContent = '...';
            button.setAttribute('aria-label', '输入页码跳转');
            split.replaceWith(button);

            button.addEventListener('click', function () {
                var form = document.createElement('form');
                form.className = 'pagination-jump-form';
                form.innerHTML = '<label class="visually-hidden">跳转页码</label><input type="number" min="1" max="' + totalPages + '" inputmode="numeric" required>';
                item.innerHTML = '';
                item.appendChild(form);
                var input = form.querySelector('input');
                input.focus();
                form.addEventListener('submit', function (event) {
                    event.preventDefault();
                    var page = Math.min(totalPages, Math.max(1, parseInt(input.value, 10) || 0));
                    var target = pageUrl(page);
                    if (target) window.location.href = target;
                });
            });
        });
    });

    function commentErrorMessage(html, fallback) {
        var documentFromResponse = new DOMParser().parseFromString(html, 'text/html');
        var message = documentFromResponse.querySelector('.message, .typecho-option-message, .notice, main h1, body > h1');
        return message && message.textContent.trim() ? message.textContent.trim() : fallback;
    }

    function bindAjaxComments(root) {
        if (!window.fetch) return;
        var form = root.querySelector('#comment-form');
        if (!form || form.dataset.ajaxBound === 'true') return;

        var commentsRoot = form.closest('#comments');
        var commentModal = commentsRoot.querySelector('[data-comment-modal]');
        var commentDialog = commentModal ? commentModal.querySelector('.comment-modal-dialog') : null;
        var commentModalHeading = commentModal ? commentModal.querySelector('.comment-modal-heading') : null;
        var lastCommentOpener = null;

        function openCommentModal(opener) {
            if (!commentModal) return;
            lastCommentOpener = opener || document.activeElement;
            if (commentDialog) {
                dragX = 0;
                dragY = 0;
                commentDialog.style.transform = '';
            }
            commentModal.hidden = false;
            document.body.classList.add('comment-modal-open');
            window.setTimeout(function () {
                form.querySelector('textarea[name="text"]').focus();
            }, 60);
        }

        if (commentDialog && commentModalHeading) {
            var dragX = 0;
            var dragY = 0;
            var dragStartX = 0;
            var dragStartY = 0;
            var dialogStartRect = null;

            commentModalHeading.addEventListener('pointerdown', function (event) {
                if (window.matchMedia('(max-width: 768px)').matches
                    || event.button !== 0
                    || event.target.closest('button, a, input, textarea')) return;
                dragStartX = event.clientX;
                dragStartY = event.clientY;
                dialogStartRect = commentDialog.getBoundingClientRect();
                commentModalHeading.setPointerCapture(event.pointerId);
                commentDialog.classList.add('is-dragging');
                event.preventDefault();
            });

            commentModalHeading.addEventListener('pointermove', function (event) {
                if (!dialogStartRect || !commentModalHeading.hasPointerCapture(event.pointerId)) return;
                var nextX = dragX + event.clientX - dragStartX;
                var nextY = dragY + event.clientY - dragStartY;
                var margin = 12;
                nextX = Math.max(nextX, margin - dialogStartRect.left + dragX);
                nextX = Math.min(nextX, window.innerWidth - margin - dialogStartRect.right + dragX);
                nextY = Math.max(nextY, margin - dialogStartRect.top + dragY);
                nextY = Math.min(nextY, window.innerHeight - margin - dialogStartRect.bottom + dragY);
                commentDialog.style.transform = 'translate(' + nextX + 'px, ' + nextY + 'px)';
            });

            function finishCommentDrag(event) {
                if (!dialogStartRect) return;
                var transform = commentDialog.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/);
                if (transform) {
                    dragX = parseFloat(transform[1]);
                    dragY = parseFloat(transform[2]);
                }
                dialogStartRect = null;
                commentDialog.classList.remove('is-dragging');
                if (commentModalHeading.hasPointerCapture(event.pointerId)) {
                    commentModalHeading.releasePointerCapture(event.pointerId);
                }
            }

            commentModalHeading.addEventListener('pointerup', finishCommentDrag);
            commentModalHeading.addEventListener('pointercancel', finishCommentDrag);
        }

        function closeCommentModal() {
            if (!commentModal || form.dataset.submitting === 'true') return;
            commentModal.hidden = true;
            document.body.classList.remove('comment-modal-open');
            if (lastCommentOpener && lastCommentOpener.isConnected) lastCommentOpener.focus();
        }

        function clearReply() {
            var parentInput = form.querySelector('input[name="parent"]');
            var responseTitle = commentsRoot.querySelector('#response');
            var cancel = form.closest('.comment-respond').querySelector('#cancel-comment-reply-link');
            if (parentInput) parentInput.remove();
            if (responseTitle) responseTitle.textContent = '发表评论';
            if (cancel) cancel.style.display = 'none';
        }

        if (commentsRoot && commentsRoot.dataset.replyBound !== 'true') {
            commentsRoot.dataset.replyBound = 'true';
            commentsRoot.addEventListener('click', function (event) {
                var reply = event.target.closest('.comment-reply a:not(.comment-delete)');
                var cancel = event.target.closest('#cancel-comment-reply-link');
                var compose = event.target.closest('[data-comment-compose]');
                var close = event.target.closest('[data-comment-modal-close]');

                if (compose) {
                    event.preventDefault();
                    clearReply();
                    openCommentModal(compose);
                    return;
                }

                if (close) {
                    event.preventDefault();
                    closeCommentModal();
                    return;
                }

                if (cancel) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    clearReply();
                    form.querySelector('textarea[name="text"]').focus();
                    return;
                }

                if (!reply) return;
                event.preventDefault();
                event.stopImmediatePropagation();

                var match = (reply.getAttribute('onclick') || '').match(/TypechoComment\.reply\([^,]+,\s*(\d+)/);
                var href = new URL(reply.href, window.location.href);
                var parentId = match ? match[1] : href.searchParams.get('replyTo');
                if (!parentId) return;

                var parentInput = form.querySelector('input[name="parent"]');
                if (!parentInput) {
                    parentInput = document.createElement('input');
                    parentInput.type = 'hidden';
                    parentInput.name = 'parent';
                    form.appendChild(parentInput);
                }
                parentInput.value = parentId;

                var comment = reply.closest('.comment-body');
                var author = comment ? comment.querySelector('.comment-author') : null;
                var responseTitle = commentsRoot.querySelector('#response');
                var cancelLink = form.closest('.comment-respond').querySelector('#cancel-comment-reply-link');
                if (responseTitle) responseTitle.textContent = author ? '回复 ' + author.textContent.trim() : '回复评论';
                if (cancelLink) cancelLink.style.display = '';

                openCommentModal(reply);
            }, true);

            document.addEventListener('keydown', function (event) {
                if (event.key === 'Escape' && commentModal && !commentModal.hidden) closeCommentModal();
            });
        }

        form.dataset.ajaxBound = 'true';
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            if (form.dataset.submitting === 'true') return;
            form.dataset.submitting = 'true';

            var button = form.querySelector('button[type="submit"]');
            var buttonText = button.querySelector('span');
            var status = form.querySelector('.comment-form-status');
            var originalText = buttonText.textContent;
            var knownCommentIds = {};
            commentsRoot.querySelectorAll('.comment-body[id]').forEach(function (comment) {
                knownCommentIds[comment.id] = true;
            });

            button.disabled = true;
            button.classList.add('is-loading');
            form.setAttribute('aria-busy', 'true');
            buttonText.textContent = '正在提交';
            status.className = 'comment-form-status visible loading';
            status.textContent = '正在提交评论，请稍候...';

            fetch(form.action, {
                method: 'POST',
                body: new FormData(form),
                credentials: 'same-origin',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            }).then(function (response) {
                return response.text().then(function (html) {
                    if (!response.ok) {
                        throw new Error(commentErrorMessage(html, '提交失败，请检查填写内容后重试。'));
                    }
                    return html;
                });
            }).then(function (html) {
                var nextDocument = new DOMParser().parseFromString(html, 'text/html');
                var nextComments = nextDocument.querySelector('#comments');
                var currentComments = document.querySelector('#comments');
                if (!nextComments) {
                    throw new Error(commentErrorMessage(html, '提交失败，请检查填写内容后重试。'));
                }
                if (!currentComments) throw new Error('评论区刷新失败，请重新载入页面。');

                var formTop = form.getBoundingClientRect().top;
                var currentHeading = currentComments.querySelector('.comments-heading');
                var nextHeading = nextComments.querySelector('.comments-heading');
                var currentList = currentComments.querySelector(':scope > .comment-list');
                var nextList = nextComments.querySelector(':scope > .comment-list');
                var currentPagination = currentComments.querySelector(':scope > .comment-pagination');
                var nextPagination = nextComments.querySelector(':scope > .comment-pagination');
                var respond = currentComments.querySelector('.comment-respond');
                var modal = currentComments.querySelector('[data-comment-modal]');
                var newCommentId = '';

                if (nextList) {
                    nextList.querySelectorAll('.comment-body[id]').forEach(function (comment) {
                        if (!knownCommentIds[comment.id]) newCommentId = comment.id;
                    });
                }

                if (currentHeading && nextHeading) currentHeading.replaceWith(nextHeading);
                if (currentList && nextList) {
                    currentList.replaceWith(nextList);
                } else if (!currentList && nextList && modal) {
                    modal.before(nextList);
                } else if (currentList && !nextList) {
                    currentList.remove();
                }
                if (currentPagination && nextPagination) {
                    currentPagination.replaceWith(nextPagination);
                } else if (!currentPagination && nextPagination && modal) {
                    var insertedList = currentComments.querySelector(':scope > .comment-list');
                    (insertedList || modal).after(nextPagination);
                } else if (currentPagination && !nextPagination) {
                    currentPagination.remove();
                }

                window.scrollBy(0, form.getBoundingClientRect().top - formTop);
                clearReply();
                form.querySelector('textarea[name="text"]').value = '';
                status.textContent = '评论已提交。';
                status.className = 'comment-form-status visible success';
                commentModal.hidden = true;
                document.body.classList.remove('comment-modal-open');
                if (newCommentId) {
                    var newComment = document.getElementById(newCommentId);
                    if (newComment) {
                        newComment.classList.add('comment-new');
                        window.requestAnimationFrame(function () {
                            scrollToTarget(newComment, 'center');
                        });
                        window.setTimeout(function () {
                            newComment.classList.remove('comment-new');
                        }, 2600);
                    }
                }
            }).catch(function (error) {
                status.textContent = error.message || '提交失败，请稍后重试。';
                status.className = 'comment-form-status visible error';
            }).finally(function () {
                if (button.isConnected) {
                    delete form.dataset.submitting;
                    form.removeAttribute('aria-busy');
                    button.disabled = false;
                    button.classList.remove('is-loading');
                    buttonText.textContent = originalText;
                }
            });
        });
    }

    bindAjaxComments(document);

    document.querySelectorAll('[data-comment-carousel]').forEach(function (carousel) {
        var slides = Array.prototype.slice.call(carousel.querySelectorAll('.sidebar-comment-slide'));
        var current = 0;
        var counter = carousel.querySelector('.sidebar-comment-controls b');
        var typingTimer = null;
        var autoplayTimer = null;
        var paused = false;
        var hovered = false;
        var focused = false;
        var autoplayStartedAt = 0;
        var autoplayRemaining = 4200;
        var transitioning = false;
        var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        slides.forEach(function (slide) {
            var paragraph = slide.querySelector('p');
            if (paragraph) paragraph.dataset.fullText = paragraph.textContent;
        });

        function scheduleAutoplay() {
            window.clearTimeout(autoplayTimer);
            if (paused || slides.length <= 1) return;
            autoplayRemaining = 4200;
            autoplayStartedAt = Date.now();
            carousel.classList.remove('comment-counting', 'comment-paused');
            void carousel.offsetWidth;
            carousel.classList.add('comment-counting');
            autoplayTimer = window.setTimeout(function () {
                autoplayStartedAt = 0;
                changeComment(current + 1);
            }, autoplayRemaining);
        }

        function updateAutoplayPause() {
            var shouldPause = hovered || focused;
            if (shouldPause === paused) return;
            paused = shouldPause;

            if (paused) {
                if (autoplayStartedAt) {
                    autoplayRemaining = Math.max(0, autoplayRemaining - (Date.now() - autoplayStartedAt));
                }
                autoplayStartedAt = 0;
                window.clearTimeout(autoplayTimer);
                carousel.classList.add('comment-paused');
            } else if (slides.length > 1 && !transitioning) {
                autoplayStartedAt = Date.now();
                if (!carousel.classList.contains('comment-counting')) {
                    carousel.classList.add('comment-counting');
                }
                carousel.classList.remove('comment-paused');
                autoplayTimer = window.setTimeout(function () {
                    autoplayStartedAt = 0;
                    changeComment(current + 1);
                }, autoplayRemaining);
            }
        }

        function typeComment(slide) {
            var paragraph = slide.querySelector('p');
            if (!paragraph) return;
            var fullText = paragraph.dataset.fullText || '';
            var characters = fullText.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [];
            window.clearTimeout(typingTimer);

            if (reduceMotion) {
                paragraph.textContent = fullText;
                paragraph.classList.remove('typing');
                transitioning = false;
                scheduleAutoplay();
                return;
            }

            var characterIndex = 0;
            paragraph.textContent = '';
            paragraph.classList.add('typing');

            function typeNextCharacter() {
                paragraph.textContent += characters[characterIndex];
                characterIndex++;
                if (characterIndex < characters.length) {
                    typingTimer = window.setTimeout(typeNextCharacter, 28);
                } else {
                    paragraph.classList.remove('typing');
                    transitioning = false;
                    scheduleAutoplay();
                }
            }

            if (characters.length) {
                typeNextCharacter();
            } else {
                paragraph.classList.remove('typing');
                transitioning = false;
                scheduleAutoplay();
            }
        }

        function showComment(index) {
            current = (index + slides.length) % slides.length;
            slides.forEach(function (slide, slideIndex) {
                slide.hidden = slideIndex !== current;
            });
            if (counter) counter.textContent = current < 9 ? '0' + (current + 1) : String(current + 1);
            typeComment(slides[current]);
        }

        function changeComment(index) {
            if (transitioning) return;
            window.clearTimeout(autoplayTimer);
            autoplayStartedAt = 0;
            carousel.classList.remove('comment-counting', 'comment-paused');

            if (reduceMotion) {
                showComment(index);
                return;
            }

            var paragraph = slides[current].querySelector('p');
            var characters = paragraph ? (paragraph.textContent.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []) : [];
            transitioning = true;
            if (paragraph) paragraph.classList.add('typing');

            function deletePreviousCharacter() {
                characters.pop();
                if (paragraph) paragraph.textContent = characters.join('');
                if (characters.length) {
                    typingTimer = window.setTimeout(deletePreviousCharacter, 12);
                } else {
                    if (paragraph) paragraph.classList.remove('typing');
                    showComment(index);
                }
            }

            if (characters.length) {
                deletePreviousCharacter();
            } else {
                showComment(index);
            }
        }

        var previous = carousel.querySelector('[data-comment-prev]');
        var next = carousel.querySelector('[data-comment-next]');
        if (slides.length <= 1) {
            if (previous) previous.disabled = true;
            if (next) next.disabled = true;
        }
        if (previous) previous.addEventListener('click', function () { changeComment(current - 1); });
        if (next) next.addEventListener('click', function () { changeComment(current + 1); });
        carousel.addEventListener('mouseenter', function () {
            hovered = true;
            updateAutoplayPause();
        });
        carousel.addEventListener('mouseleave', function () {
            hovered = false;
            updateAutoplayPause();
        });
        carousel.addEventListener('focusin', function () {
            focused = true;
            updateAutoplayPause();
        });
        carousel.addEventListener('focusout', function () {
            focused = false;
            updateAutoplayPause();
        });
        showComment(0);
    });

    var postContent = document.querySelector('#post-content');
    var toc = document.querySelector('.post-toc');

    if (postContent) {
        var protectedForm = postContent.querySelector('form.protected');
        if (protectedForm) {
            var protectedPassword = protectedForm.querySelector('input[type="password"]');
            if (protectedPassword) {
                protectedPassword.setAttribute('aria-label', '文章访问密码');
                protectedPassword.setAttribute('placeholder', '输入访问密码');
                protectedPassword.setAttribute('autocomplete', 'current-password');
            }
        }

        var contentImages = Array.prototype.slice.call(postContent.querySelectorAll('img'));
        contentImages.forEach(function (contentImage) {
            contentImage.loading = 'lazy';
            contentImage.decoding = 'async';
            var imageFrame = document.createElement('span');
            imageFrame.className = 'post-image-frame is-loading';
            var imageLoader = document.createElement('span');
            imageLoader.className = 'post-image-loader';
            imageLoader.setAttribute('aria-hidden', 'true');
            imageLoader.innerHTML = '<svg class="carbon-icon" width="22" height="22" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.4" stroke-dasharray="26 12"/></svg>';
            contentImage.parentNode.insertBefore(imageFrame, contentImage);
            imageFrame.appendChild(contentImage);
            imageFrame.appendChild(imageLoader);

            function finishImageLoading() {
                imageFrame.classList.remove('is-loading');
                if (imageLoader.parentNode) imageLoader.parentNode.removeChild(imageLoader);
            }

            contentImage.addEventListener('load', finishImageLoading);
            contentImage.addEventListener('error', finishImageLoading);
            if (contentImage.complete) finishImageLoading();
        });

        var imageLightbox = document.querySelector('[data-image-lightbox]');
        if (imageLightbox && contentImages.length) {
            var lightboxImage = imageLightbox.querySelector('.image-lightbox-stage img');
            var lightboxCaption = imageLightbox.querySelector('[data-lightbox-caption]');
            var lightboxCount = imageLightbox.querySelector('[data-lightbox-count]');
            var lightboxPrevious = imageLightbox.querySelector('[data-lightbox-prev]');
            var lightboxNext = imageLightbox.querySelector('[data-lightbox-next]');
            var lightboxClose = imageLightbox.querySelector('.image-lightbox-close');
            var lightboxIndex = 0;
            var lightboxOpener = null;
            var lightboxScale = 1;
            var lightboxX = 0;
            var lightboxY = 0;
            var lightboxDragX = 0;
            var lightboxDragY = 0;
            var lightboxDragging = false;

            function renderLightboxTransform() {
                lightboxImage.style.transform = 'translate(' + lightboxX + 'px, ' + lightboxY + 'px) scale(' + lightboxScale + ')';
                lightboxImage.classList.toggle('is-moved', lightboxScale > 1 || lightboxX !== 0 || lightboxY !== 0);
            }

            function resetLightboxTransform() {
                lightboxScale = 1;
                lightboxX = 0;
                lightboxY = 0;
                renderLightboxTransform();
            }

            function showLightboxImage(index) {
                lightboxIndex = (index + contentImages.length) % contentImages.length;
                var sourceImage = contentImages[lightboxIndex];
                lightboxImage.src = sourceImage.currentSrc || sourceImage.src;
                lightboxImage.alt = sourceImage.alt || '';
                lightboxCaption.textContent = sourceImage.alt || '';
                lightboxCaption.hidden = !sourceImage.alt;
                lightboxCount.textContent = (lightboxIndex + 1) + ' / ' + contentImages.length;
                resetLightboxTransform();
            }

            function openLightbox(image) {
                lightboxOpener = image;
                showLightboxImage(contentImages.indexOf(image));
                imageLightbox.hidden = false;
                document.body.classList.add('image-lightbox-open');
                if (lenis) lenis.stop();
                lightboxClose.focus();
            }

            function closeLightbox() {
                if (imageLightbox.hidden) return;
                imageLightbox.hidden = true;
                lightboxImage.removeAttribute('src');
                document.body.classList.remove('image-lightbox-open');
                if (lenis) lenis.start();
                if (lightboxOpener && lightboxOpener.isConnected) lightboxOpener.focus();
            }

            contentImages.forEach(function (contentImage) {
                contentImage.tabIndex = 0;
                contentImage.setAttribute('role', 'button');
                contentImage.setAttribute('aria-label', (contentImage.alt ? contentImage.alt + '，' : '') + '查看大图');
                contentImage.addEventListener('click', function (event) {
                    event.preventDefault();
                    openLightbox(contentImage);
                });
                contentImage.addEventListener('keydown', function (event) {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openLightbox(contentImage);
                    }
                });
            });

            imageLightbox.addEventListener('click', function (event) {
                if (event.target.closest('[data-lightbox-close]')) closeLightbox();
                else if (event.target.closest('[data-lightbox-prev]')) showLightboxImage(lightboxIndex - 1);
                else if (event.target.closest('[data-lightbox-next]')) showLightboxImage(lightboxIndex + 1);
            });
            if (contentImages.length < 2) {
                lightboxPrevious.hidden = true;
                lightboxNext.hidden = true;
            }
            lightboxImage.draggable = false;
            lightboxImage.addEventListener('load', resetLightboxTransform);
            lightboxImage.addEventListener('wheel', function (event) {
                event.preventDefault();
                var previousScale = lightboxScale;
                lightboxScale = Math.max(1, Math.min(5, lightboxScale + (event.deltaY < 0 ? .2 : -.2)));
                if (lightboxScale === 1) {
                    lightboxX = 0;
                    lightboxY = 0;
                } else if (previousScale > 0) {
                    lightboxX *= lightboxScale / previousScale;
                    lightboxY *= lightboxScale / previousScale;
                }
                renderLightboxTransform();
            }, { passive: false });
            lightboxImage.addEventListener('pointerdown', function (event) {
                if (event.button !== 0) return;
                lightboxDragging = true;
                lightboxDragX = event.clientX - lightboxX;
                lightboxDragY = event.clientY - lightboxY;
                lightboxImage.setPointerCapture(event.pointerId);
                lightboxImage.classList.add('is-dragging');
                event.preventDefault();
            });
            lightboxImage.addEventListener('pointermove', function (event) {
                if (!lightboxDragging || !lightboxImage.hasPointerCapture(event.pointerId)) return;
                lightboxX = event.clientX - lightboxDragX;
                lightboxY = event.clientY - lightboxDragY;
                renderLightboxTransform();
            });
            function finishLightboxDrag(event) {
                if (!lightboxDragging) return;
                lightboxDragging = false;
                lightboxImage.classList.remove('is-dragging');
                if (lightboxImage.hasPointerCapture(event.pointerId)) lightboxImage.releasePointerCapture(event.pointerId);
            }
            lightboxImage.addEventListener('pointerup', finishLightboxDrag);
            lightboxImage.addEventListener('pointercancel', finishLightboxDrag);
            lightboxImage.addEventListener('dblclick', resetLightboxTransform);
            document.addEventListener('keydown', function (event) {
                if (imageLightbox.hidden) return;
                if (event.key === 'Escape') closeLightbox();
                else if (event.key === 'ArrowLeft') showLightboxImage(lightboxIndex - 1);
                else if (event.key === 'ArrowRight') showLightboxImage(lightboxIndex + 1);
            });
        }

        postContent.querySelectorAll('li').forEach(function (item) {
            Array.prototype.slice.call(item.children).forEach(function (child) {
                if (child.tagName !== 'P' || !child.firstChild || child.firstChild.nodeType !== 3
                    || !/^ {2,}\S/.test(child.firstChild.nodeValue)) return;

                var lines = [''];
                Array.prototype.forEach.call(child.childNodes, function (node) {
                    if (node.nodeName === 'BR') {
                        lines.push('');
                    } else {
                        lines[lines.length - 1] += node.textContent;
                    }
                });
                var code = document.createElement('code');
                code.textContent = lines.map(function (line) { return line.replace(/^ {2}/, ''); }).join('\n');
                var pre = document.createElement('pre');
                pre.appendChild(code);
                child.parentNode.replaceChild(pre, child);
            });
        });

        postContent.querySelectorAll('li').forEach(function (item) {
            var existingCheckbox = item.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]');
            if (existingCheckbox) {
                item.classList.add('task-list-item');
                item.parentElement.classList.add('task-list');
                if (existingCheckbox.checked) item.classList.add('task-completed');
                return;
            }

            var textNode = null;
            Array.prototype.some.call(item.childNodes, function (node) {
                if (node.nodeType === 3 && /^\s*\[[ xX]\]\s*/.test(node.nodeValue)) {
                    textNode = node;
                    return true;
                }
                if (node.nodeType === 1 && node.tagName === 'P' && node.firstChild
                    && node.firstChild.nodeType === 3 && /^\s*\[[ xX]\]\s*/.test(node.firstChild.nodeValue)) {
                    textNode = node.firstChild;
                    return true;
                }
                return false;
            });
            if (!textNode) return;

            var marker = textNode.nodeValue.match(/^\s*\[([ xX])\]\s*/);
            textNode.nodeValue = textNode.nodeValue.replace(/^\s*\[[ xX]\]\s*/, '');
            var checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.disabled = true;
            checkbox.checked = marker[1].toLowerCase() === 'x';
            checkbox.setAttribute('aria-label', checkbox.checked ? '已完成' : '未完成');
            textNode.parentNode.insertBefore(checkbox, textNode);
            item.classList.add('task-list-item');
            if (checkbox.checked) item.classList.add('task-completed');
            item.parentElement.classList.add('task-list');

            var paragraph = checkbox.parentElement;
            if (paragraph.tagName === 'P' && paragraph.parentElement === item) {
                while (paragraph.firstChild) item.insertBefore(paragraph.firstChild, paragraph);
                item.removeChild(paragraph);
            }
        });

        var headings = Array.prototype.slice.call(postContent.querySelectorAll('h2, h3, h4'));
        var usedHeadingIds = {};

        headings.forEach(function (heading, index) {
            var baseId = heading.id || heading.textContent.trim().toLowerCase()
                .replace(/[^\w\u4e00-\u9fff-]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'section-' + (index + 1);
            var headingId = baseId;
            var suffix = 2;
            var existingHeading = document.getElementById(headingId);
            while (usedHeadingIds[headingId] || (existingHeading && existingHeading !== heading)) {
                headingId = baseId + '-' + suffix++;
                existingHeading = document.getElementById(headingId);
            }
            heading.id = headingId;
            usedHeadingIds[headingId] = true;
        });

        var tocMarkers = Array.prototype.filter.call(postContent.children, function (element) {
            return element.textContent.trim().toUpperCase() === '[TOC]';
        });

        function bindTocNavigation(container) {
            container.addEventListener('click', function (event) {
                var link = event.target.closest('a');
                if (!link) return;
                var targetId = decodeURIComponent(link.getAttribute('href').slice(1));
                var target = document.getElementById(targetId);
                if (!target) return;
                event.preventDefault();
                scrollToTarget(target, 'start');
                if (window.history && window.history.pushState) {
                    window.history.pushState(null, '', link.getAttribute('href'));
                }
            });
        }

        tocMarkers.forEach(function (marker) {
            if (!headings.length) {
                marker.remove();
                return;
            }

            var inlineToc = document.createElement('nav');
            inlineToc.className = 'post-inline-toc';
            inlineToc.setAttribute('aria-label', '本文目录');

            var title = document.createElement('div');
            title.className = 'post-inline-toc-title';
            title.textContent = '目录';
            inlineToc.appendChild(title);

            var rootList = document.createElement('ol');
            inlineToc.appendChild(rootList);
            var currentList = rootList;
            var listStack = [rootList];
            var baseLevel = parseInt(headings[0].tagName.slice(1), 10);
            var currentLevel = baseLevel;
            var lastItem = null;

            headings.forEach(function (heading) {
                var headingLevel = parseInt(heading.tagName.slice(1), 10);
                headingLevel = Math.max(baseLevel, Math.min(headingLevel, currentLevel + 1));

                if (headingLevel > currentLevel && lastItem) {
                    currentList = document.createElement('ol');
                    lastItem.appendChild(currentList);
                    listStack.push(currentList);
                    currentLevel++;
                } else {
                    while (headingLevel < currentLevel && listStack.length > 1) {
                        listStack.pop();
                        currentLevel--;
                    }
                    currentList = listStack[listStack.length - 1];
                }

                var item = document.createElement('li');
                var link = document.createElement('a');
                link.href = '#' + encodeURIComponent(heading.id);
                link.textContent = heading.textContent.trim();
                item.appendChild(link);
                currentList.appendChild(item);
                lastItem = item;
            });

            bindTocNavigation(inlineToc);
            marker.replaceWith(inlineToc);
        });

        if (toc && headings.length > 1) {
            var tocNav = toc.querySelector('nav');
            var tocLinks = headings.map(function (heading) {
                var link = document.createElement('a');
                link.href = '#' + encodeURIComponent(heading.id);
                link.className = 'toc-level-' + heading.tagName.slice(1);
                link.textContent = heading.textContent.trim();
                tocNav.appendChild(link);
                return link;
            });
            toc.hidden = false;

            tocNav.addEventListener('click', function (event) {
                var link = event.target.closest('a');
                if (!link) return;
                var targetIndex = tocLinks.indexOf(link);
                if (targetIndex < 0) return;
                event.preventDefault();
                scrollToTarget(headings[targetIndex], 'start');
                if (window.history && window.history.pushState) {
                    window.history.pushState(null, '', link.getAttribute('href'));
                }
            });

            function updateActiveToc() {
                var activeIndex = 0;
                var activeThreshold = getScrollOffset() + 32;
                headings.forEach(function (heading, index) {
                    if (heading.getBoundingClientRect().top <= activeThreshold) activeIndex = index;
                });
                tocLinks.forEach(function (link, index) {
                    link.classList.toggle('active', index === activeIndex);
                    if (index === activeIndex) link.setAttribute('aria-current', 'location');
                    else link.removeAttribute('aria-current');
                });
            }

            window.addEventListener('scroll', updateActiveToc, { passive: true });
            updateActiveToc();

            if (window.location.hash) {
                var hashTarget = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
                if (hashTarget && headings.indexOf(hashTarget) !== -1) {
                    window.requestAnimationFrame(function () { scrollToTarget(hashTarget, 'start'); });
                }
            }
        }

        var mermaidCodes = Array.prototype.slice.call(
            postContent.querySelectorAll('pre > code.language-mermaid, pre > code.lang-mermaid')
        );
        if (mermaidEnabled && mermaidCodes.length) {
            var mermaidNodes = mermaidCodes.map(function (code, index) {
                var diagram = document.createElement('div');
                diagram.className = 'mermaid';
                diagram.id = 'mermaid-diagram-' + (index + 1);
                diagram.textContent = code.textContent;
                var wrapper = document.createElement('div');
                wrapper.className = 'mermaid-diagram';
                wrapper.appendChild(diagram);
                code.parentElement.parentNode.replaceChild(wrapper, code.parentElement);
                return diagram;
            });

            function renderMermaid() {
                window.mermaid.initialize({
                    startOnLoad: false,
                    securityLevel: 'strict',
                    theme: 'neutral',
                    fontFamily: 'inherit'
                });
                window.mermaid.run({ nodes: mermaidNodes }).catch(function () {
                    mermaidNodes.forEach(function (diagram) {
                        if (!diagram.querySelector('svg')) diagram.parentElement.classList.add('mermaid-error');
                    });
                });
            }

            if (window.mermaid) {
                renderMermaid();
            } else {
                loadOptionalScript(vendorUrls.mermaid, vendorUrls.mermaidFallback, renderMermaid);
            }
        }

        var codeBlocks = Array.prototype.slice.call(postContent.querySelectorAll('pre code'));
        codeBlocks.forEach(function (code) {
            var pre = code.parentElement;
            var languageClass = Array.prototype.find.call(code.classList, function (name) {
                return name.indexOf('language-') === 0 || name.indexOf('lang-') === 0;
            });
            var language = languageClass ? languageClass.replace(/^language-|^lang-/, '') : (code.result && code.result.language ? code.result.language : 'text');
            var label = document.createElement('span');
            label.className = 'code-language';
            label.textContent = language;
            pre.appendChild(label);

            var copyButton = document.createElement('button');
            copyButton.type = 'button';
            copyButton.className = 'code-copy';
            copyButton.textContent = '复制';
            copyButton.addEventListener('click', function () {
                if (!navigator.clipboard) return;
                navigator.clipboard.writeText(code.textContent).then(function () {
                    copyButton.textContent = '已复制';
                    window.setTimeout(function () { copyButton.textContent = '复制'; }, 1600);
                });
            });
            pre.appendChild(copyButton);
        });

        if (codeHighlightEnabled && codeBlocks.length) {
            loadOptionalScript(vendorUrls.highlight, vendorUrls.highlightFallback, function () {
                if (!window.hljs) return;
                codeBlocks.forEach(function (code) {
                    if (code.isConnected) window.hljs.highlightElement(code);
                });
            });
        }
    }

    document.querySelectorAll('.post-content table').forEach(function (table) {
        if (!table.parentElement.classList.contains('table-wrap')) {
            var wrapper = document.createElement('div');
            wrapper.className = 'table-wrap';
            table.parentNode.insertBefore(wrapper, table);
            wrapper.appendChild(table);
        }
    });

    function updateScrollUi() {
        var scrollTop = window.scrollY || document.documentElement.scrollTop;
        var scrollable = document.documentElement.scrollHeight - window.innerHeight;
        if (progress) progress.style.width = (scrollable > 0 ? scrollTop / scrollable * 100 : 0) + '%';
        if (topButton) topButton.classList.toggle('visible', scrollTop > 360);
    }

    window.addEventListener('scroll', updateScrollUi, { passive: true });
    window.addEventListener('resize', updateScrollUi);
    updateScrollUi();

    if (topButton) {
        topButton.addEventListener('click', function () {
            if (lenis) {
                lenis.scrollTo(0);
                return;
            }
            window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        });
    }

    if (commentsButton) {
        commentsButton.addEventListener('click', function () {
            var comments = document.getElementById('comments');
            if (comments) scrollToTarget(comments, 'start');
        });
    }
}());
