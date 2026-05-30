window.ARNav = window.ARNav || {};

ARNav.MarkerRecognition = (function() {
    const FLOORS = {
        1: {
            id: 1,
            name: '1楼',
            description: '大厅层',
            color: '#00ff88',
            yOffset: 0
        },
        2: {
            id: 2,
            name: '2楼',
            description: '办公层',
            color: '#00bfff',
            yOffset: 3.5
        },
        3: {
            id: 3,
            name: '3楼',
            description: '实验层',
            color: '#ff6b00',
            yOffset: 7.0
        }
    };

    const FLOOR_MARKERS = {
        'floor-1': {
            id: 'floor-1',
            markerId: 'marker-floor-1',
            floorId: 1,
            preset: 'letterF',
            position: { x: 0, y: 0, z: 0 }
        },
        'floor-2': {
            id: 'floor-2',
            markerId: 'marker-floor-2',
            floorId: 2,
            preset: 'letterT',
            position: { x: 2, y: 3.5, z: 0 }
        },
        'floor-3': {
            id: 'floor-3',
            markerId: 'marker-floor-3',
            floorId: 3,
            preset: 'letterH',
            position: { x: 4, y: 7.0, z: 0 }
        },
        'stairs-1-2': {
            id: 'stairs-1-2',
            markerId: 'marker-stairs-1-2',
            connectsFloors: [1, 2],
            preset: 'letterC',
            position: { x: 0, y: 0, z: 3 },
            type: 'stairs'
        }
    };

    const ROOMS = {
        'room-101': {
            id: 'room-101',
            name: '101室',
            description: '会议室A',
            markerId: 'marker-room-101',
            floorId: 1,
            position: { x: 0, y: 0, z: 0 },
            preset: 'hiro'
        },
        'room-102': {
            id: 'room-102',
            name: '102室',
            description: '接待室',
            markerId: 'marker-room-102',
            floorId: 1,
            position: { x: 5, y: 0, z: -3 },
            preset: 'kanji'
        },
        'room-201': {
            id: 'room-201',
            name: '201室',
            description: '经理办公室',
            markerId: 'marker-room-201',
            floorId: 2,
            position: { x: -4, y: 3.5, z: 2 },
            preset: 'letterA'
        },
        'room-202': {
            id: 'room-202',
            name: '202室',
            description: '开放办公区',
            markerId: 'marker-room-202',
            floorId: 2,
            position: { x: 3, y: 3.5, z: 4 },
            preset: 'letterB'
        },
        'room-301': {
            id: 'room-301',
            name: '301室',
            description: '物理实验室',
            markerId: 'marker-room-301',
            floorId: 3,
            position: { x: 2, y: 7.0, z: -2 },
            preset: 'letterD'
        },
        'room-302': {
            id: 'room-302',
            name: '302室',
            description: '化学实验室',
            markerId: 'marker-room-302',
            floorId: 3,
            position: { x: -3, y: 7.0, z: 3 },
            preset: 'letterE'
        }
    };

    let currentFloor = 1;
    const detectedMarkers = new Map();
    const detectedFloorMarkers = new Map();
    const markerFilters = new Map();
    let isPoseTracking = false;
    
    const config = {
        positionSmoothing: 0.12,
        rotationSmoothing: 0.10,
        enablePoseTracking: true,
        maxPredictionFrames: 10,
        debugMode: false
    };

    const callbacks = {
        onMarkerDetected: [],
        onMarkerLost: [],
        onPositionUpdate: [],
        onFilteredPositionUpdate: [],
        onFloorChanged: [],
        onFloorMarkerDetected: []
    };

    function init() {
        console.log('[ARNav.MarkerRecognition] Initializing marker recognition with multi-floor support');
        console.log('[ARNav.MarkerRecognition] Floors:', Object.keys(FLOORS));
        console.log('[ARNav.MarkerRecognition] Rooms:', Object.keys(ROOMS));
        
        setupMarkerListeners();
        setupFloorMarkerListeners();
        
        Object.keys(ROOMS).forEach(roomId => {
            markerFilters.set(roomId, ARNav.Filter.getOrCreateFilter(`room-${roomId}`));
        });
        Object.keys(FLOOR_MARKERS).forEach(markerId => {
            markerFilters.set(markerId, ARNav.Filter.getOrCreateFilter(`floor-${markerId}`));
        });
        
        if (config.enablePoseTracking) {
            startPoseTracking();
        }
        
        return Object.values(ROOMS);
    }

    function setupMarkerListeners() {
        Object.values(ROOMS).forEach(room => {
            const markerEl = document.getElementById(room.markerId);
            if (markerEl) {
                markerEl.addEventListener('markerFound', () => {
                    handleMarkerFound(room);
                });
                
                markerEl.addEventListener('markerLost', () => {
                    handleMarkerLost(room);
                });

                markerEl.dataset.roomId = room.id;
                markerEl.dataset.floorId = room.floorId;
            }
        });
    }

    function setupFloorMarkerListeners() {
        Object.values(FLOOR_MARKERS).forEach(marker => {
            const markerEl = document.getElementById(marker.markerId);
            if (markerEl) {
                markerEl.addEventListener('markerFound', () => {
                    handleFloorMarkerFound(marker);
                });
                
                markerEl.addEventListener('markerLost', () => {
                    handleFloorMarkerLost(marker);
                });

                markerEl.dataset.markerType = marker.type || 'floor';
                if (marker.floorId) {
                    markerEl.dataset.floorId = marker.floorId;
                }
            }
        });
    }

    function handleMarkerFound(room) {
        console.log(`[ARNav.MarkerRecognition] Room marker detected: ${room.name} (Floor ${room.floorId})`);
        
        const filter = markerFilters.get(room.id);
        if (filter) {
            filter.consecutiveLostFrames = 0;
        }
        
        detectedMarkers.set(room.id, {
            room,
            detectedAt: Date.now(),
            isVisible: true,
            lastSeenAt: Date.now()
        });
        
        setCurrentFloor(room.floorId);
        
        const rawPos = getRawMarkerWorldPosition(room.markerId, room.position);
        if (rawPos && filter) {
            filter.positionFilter.filter(rawPos.x, rawPos.y, rawPos.z);
        }
        
        callbacks.onMarkerDetected.forEach(cb => cb(room));
    }

    function handleMarkerLost(room) {
        console.log(`[ARNav.MarkerRecognition] Room marker lost: ${room.name}`);
        
        const markerData = detectedMarkers.get(room.id);
        if (markerData) {
            markerData.isVisible = false;
        }
        
        const filter = markerFilters.get(room.id);
        if (filter) {
            filter.onMarkerLost();
        }
        
        callbacks.onMarkerLost.forEach(cb => cb(room));
    }

    function handleFloorMarkerFound(marker) {
        console.log(`[ARNav.MarkerRecognition] Floor marker detected: ${marker.id}`);
        
        const filter = markerFilters.get(marker.id);
        if (filter) {
            filter.consecutiveLostFrames = 0;
        }
        
        detectedFloorMarkers.set(marker.id, {
            marker,
            detectedAt: Date.now(),
            isVisible: true,
            lastSeenAt: Date.now()
        });
        
        if (marker.floorId) {
            setCurrentFloor(marker.floorId);
        }
        
        callbacks.onFloorMarkerDetected.forEach(cb => cb(marker));
        
        if (marker.type === 'stairs') {
            console.log(`[ARNav.MarkerRecognition] Stairs detected, connecting floors: ${marker.connectsFloors}`);
        }
    }

    function handleFloorMarkerLost(marker) {
        console.log(`[ARNav.MarkerRecognition] Floor marker lost: ${marker.id}`);
        
        const markerData = detectedFloorMarkers.get(marker.id);
        if (markerData) {
            markerData.isVisible = false;
        }
        
        const filter = markerFilters.get(marker.id);
        if (filter) {
            filter.onMarkerLost();
        }
    }

    function setCurrentFloor(floorId) {
        if (currentFloor !== floorId && FLOORS[floorId]) {
            currentFloor = floorId;
            console.log(`[ARNav.MarkerRecognition] Floor changed to: ${FLOORS[floorId].name}`);
            callbacks.onFloorChanged.forEach(cb => cb(FLOORS[floorId]));
        }
    }

    function getCurrentFloor() {
        return FLOORS[currentFloor];
    }

    function getAllFloors() {
        return Object.values(FLOORS);
    }

    function getFloorById(floorId) {
        return FLOORS[floorId] || null;
    }

    function getRoomsByFloor(floorId) {
        return Object.values(ROOMS).filter(room => room.floorId === floorId);
    }

    function startPoseTracking() {
        if (isPoseTracking) return;
        isPoseTracking = true;
        
        let frameCount = 0;
        
        function trackPoses() {
            if (!isPoseTracking) return;
            
            frameCount++;
            
            if (frameCount % 2 === 0) {
                updateAllMarkerPoses();
            }
            
            requestAnimationFrame(trackPoses);
        }
        
        trackPoses();
        console.log('[ARNav.MarkerRecognition] Pose tracking started');
    }

    function stopPoseTracking() {
        isPoseTracking = false;
        console.log('[ARNav.MarkerRecognition] Pose tracking stopped');
    }

    function updateAllMarkerPoses() {
        const visibleMarkers = Array.from(detectedMarkers.values()).filter(m => m.isVisible);
        
        visibleMarkers.forEach(markerData => {
            const room = markerData.room;
            const markerEl = document.getElementById(room.markerId);
            const filter = markerFilters.get(room.id);
            
            if (markerEl && markerEl.object3D && filter) {
                try {
                    const pose = filter.filterObject3DPose(markerEl.object3D);
                    
                    markerData.filteredPosition = pose.position;
                    markerData.filteredQuaternion = pose.quaternion;
                    markerData.lastSeenAt = Date.now();
                    
                    if (config.debugMode) {
                        const rawPos = getRawMarkerWorldPosition(room.markerId, room.position);
                        console.log(`[${room.name}] Raw: (${rawPos.x.toFixed(3)}, ${rawPos.y.toFixed(3)}, ${rawPos.z.toFixed(3)}) -> Filtered: (${pose.position.x.toFixed(3)}, ${pose.position.y.toFixed(3)}, ${pose.position.z.toFixed(3)})`);
                    }
                    
                    callbacks.onFilteredPositionUpdate.forEach(cb => cb(room, pose));
                    
                } catch (e) {
                    if (config.debugMode) {
                        console.warn(`[ARNav.MarkerRecognition] Error updating pose for ${room.name}:`, e);
                    }
                }
            }
        });
    }

    function getRawMarkerWorldPosition(markerId, defaultPosition) {
        const markerEl = document.getElementById(markerId);
        if (!markerEl) return defaultPosition;
        
        const object3D = markerEl.object3D;
        if (object3D && object3D.visible) {
            const worldPos = new THREE.Vector3();
            object3D.getWorldPosition(worldPos);
            return { x: worldPos.x, y: worldPos.y, z: worldPos.z };
        }
        
        return defaultPosition;
    }

    function getMarkerWorldPosition(roomId) {
        const room = ROOMS[roomId];
        if (!room) return null;
        return getRawMarkerWorldPosition(room.markerId, room.position);
    }

    function getFilteredWorldPosition(roomId) {
        const markerData = detectedMarkers.get(roomId);
        if (markerData && markerData.filteredPosition) {
            return markerData.filteredPosition;
        }
        
        const filter = markerFilters.get(roomId);
        const room = ROOMS[roomId];
        const rawPos = getRawMarkerWorldPosition(room.markerId, room.position);
        
        if (filter && rawPos) {
            return filter.positionFilter.filter(rawPos.x, rawPos.y, rawPos.z);
        }
        
        return rawPos;
    }

    function getFilteredMarkerPose(roomId) {
        const markerData = detectedMarkers.get(roomId);
        if (markerData && markerData.filteredPosition && markerData.filteredQuaternion) {
            return {
                position: markerData.filteredPosition,
                quaternion: markerData.filteredQuaternion
            };
        }
        
        const room = ROOMS[roomId];
        const markerEl = document.getElementById(room.markerId);
        const filter = markerFilters.get(roomId);
        
        if (markerEl && markerEl.object3D && filter) {
            return filter.filterObject3DPose(markerEl.object3D);
        }
        
        return null;
    }

    function getRoomById(roomId) {
        return ROOMS[roomId] || null;
    }

    function getAllRooms() {
        return Object.values(ROOMS);
    }

    function getDetectedMarkers() {
        return Array.from(detectedMarkers.values()).filter(m => m.isVisible);
    }

    function getCurrentRoom() {
        const visible = getDetectedMarkers();
        return visible.length > 0 ? visible[0].room : null;
    }

    function on(event, callback) {
        if (callbacks[event]) {
            callbacks[event].push(callback);
        }
    }

    function off(event, callback) {
        if (callbacks[event]) {
            const index = callbacks[event].indexOf(callback);
            if (index > -1) {
                callbacks[event].splice(index, 1);
            }
        }
    }

    function setSmoothingParameters(positionAlpha, rotationAlpha) {
        if (positionAlpha !== undefined) {
            config.positionSmoothing = Math.max(0.01, Math.min(1.0, positionAlpha));
            markerFilters.forEach(filter => {
                filter.setPositionAlpha(config.positionSmoothing);
            });
        }
        if (rotationAlpha !== undefined) {
            config.rotationSmoothing = Math.max(0.01, Math.min(1.0, rotationAlpha));
            markerFilters.forEach(filter => {
                filter.setRotationAlpha(config.rotationSmoothing);
            });
        }
        console.log(`[ARNav.MarkerRecognition] Smoothing updated - Position: ${config.positionSmoothing}, Rotation: ${config.rotationSmoothing}`);
    }

    function resetAllFilters() {
        markerFilters.forEach(filter => filter.reset());
        detectedMarkers.forEach(markerData => {
            markerData.filteredPosition = null;
            markerData.filteredQuaternion = null;
        });
        console.log('[ARNav.MarkerRecognition] All filters reset');
    }

    function setDebugMode(enabled) {
        config.debugMode = enabled;
        console.log(`[ARNav.MarkerRecognition] Debug mode ${enabled ? 'enabled' : 'disabled'}`);
    }

    function getConfig() {
        return { ...config };
    }

    function getFloorMarkers() {
        return Object.values(FLOOR_MARKERS);
    }

    function isCrossFloorNavigation(fromRoomId, toRoomId) {
        const fromRoom = ROOMS[fromRoomId];
        const toRoom = ROOMS[toRoomId];
        return fromRoom && toRoom && fromRoom.floorId !== toRoom.floorId;
    }

    return {
        init,
        getRoomById,
        getAllRooms,
        getRoomsByFloor,
        getDetectedMarkers,
        getCurrentRoom,
        getMarkerWorldPosition,
        getFilteredWorldPosition,
        getFilteredMarkerPose,
        getCurrentFloor,
        getAllFloors,
        getFloorById,
        getFloorMarkers,
        isCrossFloorNavigation,
        on,
        off,
        setSmoothingParameters,
        resetAllFilters,
        setDebugMode,
        getConfig,
        startPoseTracking,
        stopPoseTracking
    };
})();
