window.ARNav = window.ARNav || {};

ARNav.RouteCalculator = (function() {
    let currentRoute = null;

    function calculateRoute(fromRoom, toRoom) {
        if (!fromRoom || !toRoom) {
            console.error('[ARNav.RouteCalculator] Invalid rooms for route calculation');
            return null;
        }

        const isCrossFloor = ARNav.MarkerRecognition && 
            ARNav.MarkerRecognition.isCrossFloorNavigation(fromRoom.id, toRoom.id);

        if (isCrossFloor) {
            return calculateCrossFloorRoute(fromRoom, toRoom);
        } else {
            return calculateStraightRoute(fromRoom, toRoom);
        }
    }

    function calculateCrossFloorRoute(fromRoom, toRoom) {
        console.log(`[ARNav.RouteCalculator] Calculating cross-floor route: ${fromRoom.name} (F${fromRoom.floorId}) -> ${toRoom.name} (F${toRoom.floorId})`);

        const floorMarkers = ARNav.MarkerRecognition ? 
            ARNav.MarkerRecognition.getFloorMarkers() : [];
        
        const stairsMarker = floorMarkers.find(m => 
            m.type === 'stairs' && 
            m.connectsFloors && 
            m.connectsFloors.includes(fromRoom.floorId) && 
            m.connectsFloors.includes(toRoom.floorId)
        );

        const waypoints = [];
        
        const fromPos = fromRoom.position;
        const toPos = toRoom.position;

        if (stairsMarker) {
            const stairsPos = stairsMarker.position;
            
            const segment1Points = generateStraightWaypoints(fromPos, stairsPos, 3);
            waypoints.push(...segment1Points.slice(0, -1));
            
            const stairsFromPos = { 
                x: stairsPos.x, 
                y: ARNav.MarkerRecognition.getFloorById(fromRoom.floorId).yOffset, 
                z: stairsPos.z 
            };
            const stairsToPos = { 
                x: stairsPos.x, 
                y: ARNav.MarkerRecognition.getFloorById(toRoom.floorId).yOffset, 
                z: stairsPos.z 
            };
            const stairsPoints = generateVerticalWaypoints(stairsFromPos, stairsToPos, 4);
            waypoints.push(...stairsPoints.slice(0, -1));
            
            const finalStairsPos = { 
                x: stairsPos.x, 
                y: stairsToPos.y + 0.5, 
                z: stairsPos.z 
            };
            const segment2Points = generateStraightWaypoints(finalStairsPos, toPos, 3);
            waypoints.push(...segment2Points);
            
            waypoints.forEach(wp => {
                wp.floorTransition = wp.floorTransition || false;
            });
            
            waypoints[segment1Points.length - 1].floorTransition = true;
            waypoints[segment1Points.length - 1].transitionInfo = {
                fromFloor: fromRoom.floorId,
                toFloor: toRoom.floorId,
                type: 'stairs'
            };
            
        } else {
            const directPoints = generateStraightWaypoints(fromPos, toPos, 8);
            waypoints.push(...directPoints);
        }

        const distance = calculateDistance(fromPos, toPos);
        const direction = calculateDirection(fromPos, toPos);

        currentRoute = {
            from: fromRoom,
            to: toRoom,
            distance: distance,
            direction: direction,
            waypoints: waypoints,
            isCrossFloor: true,
            floors: [fromRoom.floorId, toRoom.floorId],
            viaStairs: stairsMarker ? true : false,
            createdAt: Date.now()
        };

        console.log(`[ARNav.RouteCalculator] Cross-floor route calculated: ${fromRoom.name} (F${fromRoom.floorId}) -> ${toRoom.name} (F${toRoom.floorId})`);
        console.log(`[ARNav.RouteCalculator] Distance: ${distance.toFixed(2)}m, Waypoints: ${waypoints.length}`);

        return currentRoute;
    }

    function calculateStraightRoute(fromRoom, toRoom) {
        const fromPos = fromRoom.position;
        const toPos = toRoom.position;

        const distance = calculateDistance(fromPos, toPos);
        const direction = calculateDirection(fromPos, toPos);
        const waypoints = generateStraightWaypoints(fromPos, toPos, 5);

        currentRoute = {
            from: fromRoom,
            to: toRoom,
            distance: distance,
            direction: direction,
            waypoints: waypoints,
            isCrossFloor: false,
            floors: [fromRoom.floorId],
            createdAt: Date.now()
        };

        console.log(`[ARNav.RouteCalculator] Same-floor route calculated: ${fromRoom.name} -> ${toRoom.name}`);
        console.log(`[ARNav.RouteCalculator] Distance: ${distance.toFixed(2)}m`);

        return currentRoute;
    }

    function calculateDistance(pos1, pos2) {
        const dx = pos2.x - pos1.x;
        const dy = pos2.y - pos1.y;
        const dz = pos2.z - pos1.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    function calculateDirection(fromPos, toPos) {
        const dx = toPos.x - fromPos.x;
        const dz = toPos.z - fromPos.z;

        const yaw = Math.atan2(dx, dz) * (180 / Math.PI);
        const pitch = 0;
        const roll = 0;

        return { x: pitch, y: yaw, z: roll };
    }

    function generateStraightWaypoints(fromPos, toPos, numPoints) {
        const waypoints = [];
        numPoints = Math.max(2, numPoints);

        for (let i = 0; i <= numPoints; i++) {
            const t = i / numPoints;
            waypoints.push({
                x: fromPos.x + (toPos.x - fromPos.x) * t,
                y: fromPos.y + (toPos.y - fromPos.y) * t + 0.5,
                z: fromPos.z + (toPos.z - fromPos.z) * t,
                floorTransition: false
            });
        }

        return waypoints;
    }

    function generateVerticalWaypoints(fromPos, toPos, numPoints) {
        const waypoints = [];
        numPoints = Math.max(2, numPoints);

        for (let i = 0; i <= numPoints; i++) {
            const t = i / numPoints;
            waypoints.push({
                x: fromPos.x + (toPos.x - fromPos.x) * t,
                y: fromPos.y + (toPos.y - fromPos.y) * t + 0.5,
                z: fromPos.z + (toPos.z - fromPos.z) * t,
                floorTransition: true,
                vertical: true
            });
        }

        return waypoints;
    }

    function getCurrentRoute() {
        return currentRoute;
    }

    function clearRoute() {
        currentRoute = null;
        console.log('[ARNav.RouteCalculator] Route cleared');
    }

    function getRouteStats() {
        if (!currentRoute) return null;

        const floorInfo = currentRoute.isCrossFloor ? 
            `跨楼层 (F${currentRoute.from.floorId}→F${currentRoute.to.floorId})` : 
            `F${currentRoute.from.floorId}层`;

        return {
            fromName: currentRoute.from.name,
            toName: currentRoute.to.name,
            distance: currentRoute.distance.toFixed(2),
            estimatedTime: estimateTime(currentRoute.distance, currentRoute.isCrossFloor),
            floorInfo: floorInfo,
            isCrossFloor: currentRoute.isCrossFloor
        };
    }

    function estimateTime(distance, isCrossFloor = false) {
        const walkingSpeed = 1.4;
        const stairsTime = isCrossFloor ? 30 : 0;
        const timeSeconds = distance / walkingSpeed + stairsTime;
        
        if (timeSeconds < 60) {
            return `${Math.round(timeSeconds)}秒`;
        } else {
            const minutes = Math.floor(timeSeconds / 60);
            const seconds = Math.round(timeSeconds % 60);
            return `${minutes}分${seconds}秒`;
        }
    }

    function updateRouteFromWorldPositions(fromRoom, toRoom) {
        const MarkerRecognition = ARNav.MarkerRecognition;
        if (!MarkerRecognition) {
            return calculateRoute(fromRoom, toRoom);
        }

        const fromWorldPos = MarkerRecognition.getFilteredWorldPosition(fromRoom.id);
        const toWorldPos = MarkerRecognition.getFilteredWorldPosition(toRoom.id);

        if (fromWorldPos && toWorldPos) {
            const isCrossFloor = fromRoom.floorId !== toRoom.floorId;
            
            if (isCrossFloor) {
                return calculateCrossFloorRoute(fromRoom, toRoom);
            }

            const distance = calculateDistance(fromWorldPos, toWorldPos);
            const direction = calculateDirection(fromWorldPos, toWorldPos);
            const waypoints = generateStraightWaypoints(fromWorldPos, toWorldPos, 5);

            currentRoute = {
                from: fromRoom,
                to: toRoom,
                distance: distance,
                direction: direction,
                waypoints: waypoints,
                isCrossFloor: false,
                floors: [fromRoom.floorId],
                createdAt: Date.now()
            };

            console.log(`[ARNav.RouteCalculator] Route updated with world positions`);
            return currentRoute;
        }

        return calculateRoute(fromRoom, toRoom);
    }

    function getFloorTransitionPoints(route) {
        if (!route || !route.waypoints) return [];
        return route.waypoints.filter(wp => wp.floorTransition);
    }

    return {
        calculateRoute,
        calculateStraightRoute,
        calculateCrossFloorRoute,
        updateRouteFromWorldPositions,
        getCurrentRoute,
        getRouteStats,
        getFloorTransitionPoints,
        clearRoute
    };
})();
