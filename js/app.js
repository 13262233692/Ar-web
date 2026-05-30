window.ARNav = window.ARNav || {};

ARNav.App = (function() {
    let selectedDestination = null;
    let currentLocation = null;
    let isNavigating = false;
    let selectedFloor = null;

    async function init() {
        console.log('[ARNav.App] Initializing AR Indoor Navigation App with Multi-floor Support');

        try {
            await ARNav.Scene.init();
            console.log('[ARNav.App] Scene initialized');
        } catch (error) {
            console.warn('[ARNav.App] Scene init warning:', error.message);
        }

        ARNav.MarkerRecognition.init();
        console.log('[ARNav.App] Marker recognition initialized');

        setupEventListeners();
        setupUIControls();
        setupFloorControls();

        const currentFloor = ARNav.MarkerRecognition.getCurrentFloor();
        if (currentFloor) {
            selectedFloor = currentFloor.id;
            updateFloorDisplay(currentFloor);
        }

        console.log('[ARNav.App] App initialized successfully');
        updateStatus('等待扫描标记...');
    }

    function setupEventListeners() {
        ARNav.MarkerRecognition.on('onMarkerDetected', (room) => {
            currentLocation = room;
            
            const floor = ARNav.MarkerRecognition.getFloorById(room.floorId);
            updateFloorDisplay(floor);
            selectedFloor = room.floorId;
            
            filterRoomsByFloor(room.floorId);
            
            updateStatus(`当前位置: ${room.name} (${floor.name})`);
            
            if (selectedDestination && !isNavigating) {
                startNavigation();
            } else if (!selectedDestination) {
                updateStatus(`已扫描 ${room.name}，请选择目标房间`);
            }

            highlightCurrentRoom(room.id);
        });

        ARNav.MarkerRecognition.on('onMarkerLost', (room) => {
            if (currentLocation && currentLocation.id === room.id) {
                updateStatus('标记丢失，请重新扫描');
            }
        });

        ARNav.MarkerRecognition.on('onFloorChanged', (floor) => {
            console.log(`[ARNav.App] Floor changed to: ${floor.name}`);
            updateFloorDisplay(floor);
            filterRoomsByFloor(floor.id);
        });

        ARNav.MarkerRecognition.on('onFloorMarkerDetected', (marker) => {
            if (marker.floorId) {
                selectedFloor = marker.floorId;
                filterRoomsByFloor(marker.floorId);
            }
        });
    }

    function setupUIControls() {
        const rooms = ARNav.MarkerRecognition.getAllRooms();
        const roomList = document.getElementById('room-list');
        
        if (roomList) {
            rooms.forEach(room => {
                const floor = ARNav.MarkerRecognition.getFloorById(room.floorId);
                const roomBtn = document.createElement('button');
                roomBtn.className = 'room-btn';
                roomBtn.dataset.roomId = room.id;
                roomBtn.dataset.floorId = room.floorId;
                roomBtn.innerHTML = `
                    <div class="room-name">${room.name}</div>
                    <div class="room-desc">${room.description}</div>
                    <div class="room-floor" style="color: ${floor.color}; font-size: 10px; margin-top: 2px;">${floor.name}</div>
                `;
                roomBtn.addEventListener('click', () => selectDestination(room.id));
                roomList.appendChild(roomBtn);
            });
        }

        const startBtn = document.getElementById('start-nav-btn');
        if (startBtn) {
            startBtn.addEventListener('click', startNavigation);
        }

        const stopBtn = document.getElementById('stop-nav-btn');
        if (stopBtn) {
            stopBtn.addEventListener('click', stopNavigation);
        }

        const toggleBtn = document.getElementById('toggle-ui-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', toggleUI);
        }

        setupDebugControls();
    }

    function setupFloorControls() {
        const floors = ARNav.MarkerRecognition.getAllFloors();
        const floorTabs = document.getElementById('floor-tabs');
        
        if (floorTabs) {
            floors.forEach((floor, index) => {
                const tab = document.createElement('button');
                tab.className = 'floor-tab';
                tab.dataset.floorId = floor.id;
                tab.style.backgroundColor = floor.color;
                tab.style.color = '#000';
                tab.innerHTML = `${floor.name}`;
                tab.title = floor.description;
                tab.addEventListener('click', () => {
                    selectedFloor = floor.id;
                    filterRoomsByFloor(floor.id);
                    updateFloorDisplay(floor);
                    highlightFloorTab(floor.id);
                });
                floorTabs.appendChild(tab);

                if (index === 0) {
                    tab.classList.add('active');
                    selectedFloor = floor.id;
                }
            });
        }
    }

    function highlightFloorTab(floorId) {
        document.querySelectorAll('.floor-tab').forEach(tab => {
            tab.classList.remove('active');
            if (parseInt(tab.dataset.floorId) === floorId) {
                tab.classList.add('active');
            }
        });
    }

    function filterRoomsByFloor(floorId) {
        const allRooms = document.querySelectorAll('.room-btn');
        allRooms.forEach(btn => {
            const btnFloorId = parseInt(btn.dataset.floorId);
            if (floorId === null || btnFloorId === floorId) {
                btn.style.display = 'block';
            } else {
                btn.style.display = 'none';
            }
        });
    }

    function updateFloorDisplay(floor) {
        const floorIndicator = document.getElementById('floor-indicator');
        if (floorIndicator) {
            floorIndicator.textContent = floor.name;
            floorIndicator.style.backgroundColor = floor.color;
            floorIndicator.style.color = '#000';
        }

        const floorInfo = document.getElementById('current-floor-info');
        if (floorInfo) {
            floorInfo.innerHTML = `当前楼层: <span style="color: ${floor.color}">${floor.name}</span> - ${floor.description}`;
        }
    }

    function setupDebugControls() {
        const toggleDebugBtn = document.getElementById('toggle-debug-btn');
        const debugControls = document.getElementById('debug-controls');
        
        if (toggleDebugBtn && debugControls) {
            toggleDebugBtn.addEventListener('click', () => {
                const isHidden = debugControls.style.display === 'none';
                debugControls.style.display = isHidden ? 'block' : 'none';
                toggleDebugBtn.textContent = isHidden ? '⚙️ 隐藏高级设置' : '⚙️ 显示高级设置';
            });
        }

        const positionAlphaSlider = document.getElementById('position-alpha');
        const positionAlphaValue = document.getElementById('position-alpha-value');
        if (positionAlphaSlider) {
            positionAlphaSlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                positionAlphaValue.textContent = value.toFixed(2);
                updateSmoothing(value, undefined);
            });
        }

        const rotationAlphaSlider = document.getElementById('rotation-alpha');
        const rotationAlphaValue = document.getElementById('rotation-alpha-value');
        if (rotationAlphaSlider) {
            rotationAlphaSlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                rotationAlphaValue.textContent = value.toFixed(2);
                updateSmoothing(undefined, value);
            });
        }

        const debugModeCheckbox = document.getElementById('debug-mode');
        if (debugModeCheckbox) {
            debugModeCheckbox.addEventListener('change', (e) => {
                if (ARNav.MarkerRecognition) {
                    ARNav.MarkerRecognition.setDebugMode(e.target.checked);
                }
            });
        }

        const resetFiltersBtn = document.getElementById('reset-filters-btn');
        if (resetFiltersBtn) {
            resetFiltersBtn.addEventListener('click', () => {
                if (ARNav.MarkerRecognition) {
                    ARNav.MarkerRecognition.resetAllFilters();
                }
                if (ARNav.Filter) {
                    ARNav.Filter.resetAllFilters();
                }
                updateStatus('所有滤波器已重置');
            });
        }

        const showAllRoomsBtn = document.getElementById('show-all-rooms-btn');
        if (showAllRoomsBtn) {
            showAllRoomsBtn.addEventListener('click', () => {
                selectedFloor = null;
                filterRoomsByFloor(null);
                document.querySelectorAll('.floor-tab').forEach(tab => tab.classList.remove('active'));
                updateStatus('显示所有楼层房间');
            });
        }
    }

    function updateSmoothing(positionAlpha, rotationAlpha) {
        if (ARNav.MarkerRecognition) {
            ARNav.MarkerRecognition.setSmoothingParameters(positionAlpha, rotationAlpha);
        }
        if (ARNav.NavigationArrow) {
            ARNav.NavigationArrow.setSmoothingParameters(positionAlpha, rotationAlpha);
        }
    }

    function selectDestination(roomId) {
        selectedDestination = ARNav.MarkerRecognition.getRoomById(roomId);
        
        document.querySelectorAll('.room-btn').forEach(btn => {
            btn.classList.remove('selected');
        });
        
        const selectedBtn = document.querySelector(`[data-room-id="${roomId}"]`);
        if (selectedBtn) {
            selectedBtn.classList.add('selected');
        }

        const floor = ARNav.MarkerRecognition.getFloorById(selectedDestination.floorId);
        const isCrossFloor = currentLocation && currentLocation.floorId !== selectedDestination.floorId;
        
        document.getElementById('destination-info').innerHTML = `
            目标: ${selectedDestination.name} (${selectedDestination.description})
            ${isCrossFloor ? `<br><span style="color: #ff6b00">跨楼层导航: ${floor.name}</span>` : ''}
        `;

        updateStatus(`已选择目标: ${selectedDestination.name} (${floor.name})`);

        if (currentLocation) {
            startNavigation();
        } else {
            updateStatus('请扫描当前位置标记以开始导航');
        }
    }

    function startNavigation() {
        if (!currentLocation) {
            updateStatus('请先扫描当前位置标记');
            return;
        }

        if (!selectedDestination) {
            updateStatus('请先选择目标房间');
            return;
        }

        if (currentLocation.id === selectedDestination.id) {
            updateStatus('您已在目标位置');
            return;
        }

        isNavigating = true;

        const route = ARNav.RouteCalculator.updateRouteFromWorldPositions(
            currentLocation,
            selectedDestination
        );

        if (route) {
            ARNav.NavigationArrow.showNavigation(route);
            updateNavigationUI(route);
            
            const fromFloor = ARNav.MarkerRecognition.getFloorById(currentLocation.floorId);
            const toFloor = ARNav.MarkerRecognition.getFloorById(selectedDestination.floorId);
            const floorText = route.isCrossFloor ? 
                `${fromFloor.name} → ${toFloor.name} (跨楼层)` : 
                fromFloor.name;
                
            updateStatus(`导航中: ${currentLocation.name} → ${selectedDestination.name} [${floorText}]`);
            
            const navPanel = document.getElementById('navigation-panel');
            navPanel.classList.add('active');
            
            if (route.isCrossFloor) {
                navPanel.classList.add('cross-floor');
            } else {
                navPanel.classList.remove('cross-floor');
            }
        }
    }

    function stopNavigation() {
        isNavigating = false;
        ARNav.NavigationArrow.clearNavigation();
        ARNav.RouteCalculator.clearRoute();
        
        document.getElementById('navigation-panel').classList.remove('active');
        document.getElementById('route-info').innerHTML = '';
        
        updateStatus('导航已停止');
    }

    function updateNavigationUI(route) {
        const stats = ARNav.RouteCalculator.getRouteStats();
        if (stats) {
            document.getElementById('route-info').innerHTML = `
                <div class="route-stat">
                    <strong>${stats.distance}m</strong>
                    <span>距离</span>
                </div>
                <div class="route-stat">
                    <strong>${stats.estimatedTime}</strong>
                    <span>预计</span>
                </div>
                ${stats.isCrossFloor ? `
                <div class="route-stat" style="color: #ff6b00">
                    <strong>跨楼层</strong>
                    <span>${stats.floorInfo}</span>
                </div>` : ''}
            `;
        }
    }

    function updateStatus(message) {
        const statusEl = document.getElementById('status-bar');
        if (statusEl) {
            statusEl.textContent = message;
        }
        console.log(`[ARNav.App] Status: ${message}`);
    }

    function highlightCurrentRoom(roomId) {
        document.querySelectorAll('.room-btn').forEach(btn => {
            btn.classList.remove('current');
            if (btn.dataset.roomId === roomId) {
                btn.classList.add('current');
            }
        });
    }

    function toggleUI() {
        const uiPanel = document.getElementById('ui-panel');
        if (uiPanel) {
            uiPanel.classList.toggle('collapsed');
        }
    }

    function getCurrentLocation() {
        return currentLocation;
    }

    function getSelectedDestination() {
        return selectedDestination;
    }

    function isNavigationActive() {
        return isNavigating;
    }

    function getSelectedFloor() {
        return selectedFloor;
    }

    return {
        init,
        startNavigation,
        stopNavigation,
        selectDestination,
        getCurrentLocation,
        getSelectedDestination,
        isNavigationActive,
        getSelectedFloor,
        updateSmoothing
    };
})();

document.addEventListener('DOMContentLoaded', () => {
    ARNav.App.init();
});

window.addEventListener('load', () => {
    if (!ARNav.Scene.isReady()) {
        console.log('[ARNav.App] Scene not ready on load, reinitializing...');
        ARNav.Scene.init();
    }
});
