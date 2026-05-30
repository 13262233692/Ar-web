window.ARNav = window.ARNav || {};

ARNav.Scene = (function() {
    let sceneEl = null;
    let cameraEl = null;
    let arToolkitSource = null;
    let arToolkitContext = null;
    let isInitialized = false;

    function init() {
        return new Promise((resolve, reject) => {
            if (isInitialized) {
                resolve(sceneEl);
                return;
            }

            sceneEl = document.querySelector('a-scene');
            if (!sceneEl) {
                reject(new Error('a-scene element not found'));
                return;
            }

            sceneEl.addEventListener('loaded', () => {
                cameraEl = sceneEl.querySelector('a-entity[camera]');
                console.log('[ARNav.Scene] A-Frame scene loaded');
                
                sceneEl.addEventListener('arjs-context-loaded', () => {
                    isInitialized = true;
                    console.log('[ARNav.Scene] AR.js context initialized');
                    resolve(sceneEl);
                });
            });

            setTimeout(() => {
                if (!isInitialized) {
                    isInitialized = true;
                    console.log('[ARNav.Scene] Initialized with fallback timeout');
                    resolve(sceneEl);
                }
            }, 5000);
        });
    }

    function getScene() {
        return sceneEl;
    }

    function getCamera() {
        return cameraEl;
    }

    function addEntity(entity) {
        if (sceneEl) {
            sceneEl.appendChild(entity);
        }
    }

    function removeEntity(entityId) {
        const entity = document.getElementById(entityId);
        if (entity && sceneEl) {
            sceneEl.removeChild(entity);
        }
    }

    function isReady() {
        return isInitialized;
    }

    return {
        init,
        getScene,
        getCamera,
        addEntity,
        removeEntity,
        isReady
    };
})();
