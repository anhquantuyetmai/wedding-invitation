import { progress } from './progress.js';
import { cache } from '../../connection/cache.js';

export const image = (() => {

    /**
     * @type {NodeListOf<HTMLImageElement>|null}
     */
    let images = null;

    /**
     * @type {ReturnType<typeof cache>|null}
     */
    let c = null;

    /**
     * @type {object[]}
     */
    const urlCache = [];

    /**
     * Ảnh cần có trước khi hiện màn hình "Mở thiệp". Các ảnh khác tải ngầm, không bắt khách chờ.
     * @param {HTMLImageElement} el
     * @returns {boolean}
     */
    const isCritical = (el) => el.hasAttribute('fetchpriority') || el.closest('#welcome') !== null;

    /**
     * @param {HTMLImageElement} el
     * @param {boolean} [skip=false]
     * @returns {void}
     */
    const done = (el, skip = false) => {
        if (isCritical(el)) {
            progress.complete('image', skip);
        }
    };

    /**
     * @param {string} src 
     * @returns {Promise<HTMLImageElement>}
     */
    const loadedImage = (src) => new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = src;
    });

    /**
     * @param {HTMLImageElement} el 
     * @param {string} src 
     * @returns {Promise<void>}
     */
    const appendImage = (el, src) => loadedImage(src).then((img) => {
        el.width = img.naturalWidth;
        el.height = img.naturalHeight;
        el.classList.remove('opacity-0');
        el.src = img.src;
        img.remove();

        done(el);
    }).catch((err) => {
        // Ảnh lỗi không được làm treo thiệp: hiện ảnh gốc và tính là đã xong.
        console.error(err);
        el.src = el.getAttribute('data-src') ?? el.src;
        el.classList.remove('opacity-0');
        done(el, true);
    });

    /**
     * @param {HTMLImageElement} el 
     * @returns {void}
     */
    const getByFetch = (el) => {
        urlCache.push({
            url: el.getAttribute('data-src'),
            res: (url) => appendImage(el, url),
            rej: (err) => {
                console.error(err);
                done(el, true);
            },
        });
    };

    /**
     * @param {HTMLImageElement} el 
     * @returns {void}
     */
    const getByDefault = (el) => {
        el.onerror = () => done(el, true);
        el.onload = () => {
            el.width = el.naturalWidth;
            el.height = el.naturalHeight;
            done(el);
        };

        if (el.complete && el.naturalWidth !== 0 && el.naturalHeight !== 0) {
            done(el);
        } else if (el.complete) {
            done(el, true);
        }
    };

    /**
     * @returns {boolean}
     */
    const hasDataSrc = () => Array.from(images).some((i) => i.hasAttribute('data-src'));

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const imgs = Array.from(images);

        /**
         * @param {function} filter 
         * @returns {Promise<void>}
         */
        const runGroup = async (filter) => {
            urlCache.length = 0;
            imgs.filter(filter).forEach((el) => el.hasAttribute('data-src') ? getByFetch(el) : getByDefault(el));
            await c.run(urlCache, progress.getAbort());
        };

        await runGroup(isCritical);
        await runGroup((el) => !isCritical(el));
    };

    /**
     * @param {string} blobUrl 
     * @returns {void}
     */
    const download = (blobUrl) => {
        c.download(blobUrl, `${window.location.hostname}_image_${Date.now()}`);
    };

    /**
     * @returns {object}
     */
    const init = () => {
        c = cache('image').withForceCache();
        images = document.querySelectorAll('img');
        Array.from(images).filter(isCritical).forEach(progress.add);

        return {
            load,
            download,
            hasDataSrc,
        };
    };

    return {
        init,
    };
})();