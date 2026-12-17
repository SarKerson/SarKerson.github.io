"""Check post covers on a served Jekyll build with Playwright and Chromium.

Example: python docs/check_covers.py http://127.0.0.1:4000
"""
from shutil import which
import sys
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright


def check(scope, selector, url):
    images = scope.locator(selector)
    assert images.count() == 1, f'Missing or repeated cover: {url}'
    image = images.first
    image.evaluate("async i => { i.loading = 'eager'; await i.decode() }")
    for width in (375, 1280):
        image.page.set_viewport_size({'width': width, 'height': 850})
        box = image.bounding_box()
        assert box and box['width'] > 0 and box['height'] > 0, url
        assert 0 <= box['x'] and box['x'] + box['width'] <= width, url
        assert abs(box['width'] / box['height'] - 1600 / 876) < .01, url
    return image.get_attribute('src')


def audit(page, base):
    urls = {}
    visited = set()
    listing = base
    while listing:
        assert listing not in visited, f'Pagination cycle at {listing}'
        visited.add(listing)
        assert page.goto(listing, wait_until='domcontentloaded').ok, listing
        stories = page.locator('.story')
        assert stories.count(), listing
        for story in stories.all():
            href = story.get_attribute('href')
            assert href not in urls, href
            urls[href] = check(story, 'img', href)
        older = page.locator('.pager .next a')
        listing = urljoin(listing, older.get_attribute('href')) if older.count() else None

    assert page.goto(urljoin(base, 'skills/'), wait_until='domcontentloaded').ok
    entries = page.locator('.skills-index li')
    assert entries.count()
    for entry in entries.all():
        href = entry.locator('a').get_attribute('href')
        assert check(entry, 'img', href) == urls[href], href

    for href, src in urls.items():
        assert page.goto(urljoin(base, href), wait_until='domcontentloaded').ok, href
        assert check(page, '.story-plate img', href) == src, href
        assert page.locator('.story-plate figcaption').inner_text().strip(), href
    print(f'Checked {len(urls)} covers across {len(visited)} index pages, Skills and article pages.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        tab = browser.new_page(service_workers='block')
        # Only first-party layout and cover assets are needed for this check.
        site = sys.argv[1].rstrip('/') + '/'
        tab.route('**/*', lambda route: route.continue_()
                  if route.request.url.startswith(site) else route.abort())
        audit(tab, site)
        browser.close()
