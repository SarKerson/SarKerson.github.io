"""Compare the static site with native recognition. Run from the blog root."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
src = root.parent / 'jianpu-eval'
sys.path.insert(0, str(src))
from PIL import Image
from web_app import DEFAULT_TRAINING, read_page, train_templates

templates = train_templates(DEFAULT_TRAINING)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page()
    posts = []
    page.on('request', lambda req: posts.append(req.url) if req.method == 'POST' else None)
    base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8091'
    page.goto(base + '/pages/jianpu/')
    assert page.title() == page.inner_text('h1') == '简谱识别'
    assert page.locator('#sample-button img').evaluate('img => img.naturalWidth > 0')
    assert page.locator('.workspace').is_hidden()
    assert '32 小节' in page.inner_text('#sample-button')
    assert page.locator('#sample-button img').get_attribute('src') == 'autumn.png'
    page.click('#sample-button')
    for example in ('autumn.png', 'sample.png', 'model-sample.png'):
        path = root / 'pages/jianpu' / example if example != 'model-sample.png' else src / 'web' / example
        if example == 'sample.png':
            page.set_input_files('#upload-input', path)
        elif example == 'model-sample.png':
            page.set_viewport_size({'width': 375, 'height': 812})
            page.set_input_files('#upload-input', dict(name='bad.png', mimeType='image/png', buffer=b'bad'))
            page.get_by_text('暂时无法识别').wait_for(timeout=10000)
            page.set_input_files('#upload-input', path)
        page.wait_for_selector('#result-content', timeout=120000)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expected = read_page(Image.open(path).convert('RGB'), templates)['body_jpt']
        if example == 'autumn.png':
            assert expected == Path(__file__).with_name('autumn.jpt').read_text()
            assert page.inner_text('#score-rows') == '8'
            assert page.locator('.measure').count() == 32
            assert page.locator('.pitch').count() == 117
        elif example == 'sample.png':
            assert expected == (
                'JPT/0.1; key=F; meter=4/4; tonic_octave=?\n'
                '| 3@0:1/8 2@0:1/8 1@0:1/8 6@-1:1/8 5@-1:1/2 | '
                '0@0:1/8 6@-1:1/8 1@0:1/8 4@0:1/8 6@0:1/8 6@0:1/4 5@0:1/8 |'
            )
        page.click('#view-toggle')
        assert page.inner_text('#jpt-text') == expected
        with page.expect_download() as event:
            page.click('#download-button')
        assert event.value.path().read_text() == expected
        print(example, 'JPT matches native output')
    assert not posts, posts
    # The article replays measurements. Exercise both ways to explore the grid.
    page.goto(base + '/2026/12/16/jianpu-in-browser/', wait_until='domcontentloaded')
    field = page.locator('.probe-field')
    field.wait_for(timeout=10000)
    output = page.locator('.probe-reading output')
    for index, token in enumerate(('6@1:1/8', '6@0:3/16', '6@-1:1/8')):
        page.locator('[data-location]').nth(index).click()
        assert output.inner_text().endswith(token)
    field.press('ArrowRight')
    assert output.inner_text().startswith('(430, 420)')
    field.click(position={'x': 1, 'y': 1})
    assert output.inner_text().endswith('6@0:1/8')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('Article dot probe matches measured outputs')
    browser.close()
