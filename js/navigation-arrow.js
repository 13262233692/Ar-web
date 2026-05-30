window.ARNav = window.ARNav || {};

ARNav.NavigationArrow = (function() {
    const arrows = [];
    const pathLineId = 'navigation-path-line';
    const destinationMarkerId = 'destination-marker';
    const floorLabels = [];
    let animationFrameId = null;
    let isAnimating = false;
    let currentRoute = null;
    
    const config = {
        positionSmoothing: 0.12,
        rotationSmoothing: 0.10,
        arrowAnimationEnabled: true,
        maxSmoothingFrames: 3,
        showFloorLabels: true,
        showTransitionMarkers: true
    };

    const filters = {
        pathLine: null,
        destination: null
    };

    function initFilters() {
        filters.pathLine = new ARNav.Filter.Vector3Filter(config.positionSmoothing);
        filters.destination = {
            position: new ARNav.Filter.Vector3Filter(config.positionSmoothing),
            ringScale: new ARNav.Filter.LowPassFilter(0.2)
        };
        
        arrows.forEach((arrow, index) => {
            arrow.filters = {
                position: new ARNav.Filter.Vector3Filter(config.positionSmoothing),
                rotation: new ARNav.Filter.EulerFilter(config.rotationSmoothing)
            };
        });
    }

    function showNavigation(route) {
        if (!route) {
            console.error('[ARNav.NavigationArrow] No route provided');
            return;
        }

        clearNavigation();
        currentRoute = route;
        console.log('[ARNav.NavigationArrow] Showing navigation arrows with floor support');

        initFilters();
        createPathLine(route.waypoints);
        createDestinationMarker(route.to);

        route.waypoints.forEach((waypoint, index) => {
            if (index < route.waypoints.length - 1) {
                const nextWaypoint = route.waypoints[index + 1];
                const arrow = createArrow(waypoint, nextWaypoint, index, route.waypoints.length, route);
                arrows.push(arrow);
                
                if (config.showFloorLabels) {
                    const label = createFloorLabel(waypoint, index, route);
                    if (label) floorLabels.push(label);
                }
            }
        });

        if (config.showTransitionMarkers && route.isCrossFloor) {
            createFloorTransitionMarkers(route);
        }

        startAnimation();
    }

    function createArrow(position, targetPosition, index, total, route) {
        const arrowContainer = document.createElement('a-entity');
        arrowContainer.setAttribute('id', `nav-arrow-${index}`);
        arrowContainer.setAttribute('position', `${position.x} ${position.y} ${position.z}`);
        
        const direction = calculateLookAt(position, targetPosition);
        arrowContainer.setAttribute('rotation', `${direction.x} ${direction.y} ${direction.z}`);

        const isVertical = position.vertical || false;
        const coneHeight = isVertical ? 0.6 : 0.4;
        const coneColor = isVertical ? '#ff6b00' : '#00ff00';
        
        const arrowCone = document.createElement('a-cone');
        arrowCone.setAttribute('radius-bottom', '0.15');
        arrowCone.setAttribute('height', coneHeight.toString());
        arrowCone.setAttribute('color', coneColor);
        arrowCone.setAttribute('rotation', '0 0 180');
        arrowCone.setAttribute('position', `0 ${coneHeight/2} 0`);
        arrowCone.setAttribute('material', `shader: flat; emissive: ${coneColor}; emissiveIntensity: 0.5`);

        const shaftHeight = isVertical ? 0.5 : 0.3;
        const arrowShaft = document.createElement('a-cylinder');
        arrowShaft.setAttribute('radius', '0.05');
        arrowShaft.setAttribute('height', shaftHeight.toString());
        arrowShaft.setAttribute('color', isVertical ? '#cc5500' : '#00cc00');
        arrowShaft.setAttribute('position', `0 -${shaftHeight/2} 0`);
        arrowShaft.setAttribute('material', `shader: flat; emissive: ${isVertical ? '#cc5500' : '#00cc00'}; emissiveIntensity: 0.3`);

        arrowContainer.appendChild(arrowCone);
        arrowContainer.appendChild(arrowShaft);

        arrowContainer.dataset.originalY = position.y;
        arrowContainer.dataset.baseX = position.x;
        arrowContainer.dataset.baseY = position.y;
        arrowContainer.dataset.baseZ = position.z;
        arrowContainer.dataset.index = index;
        arrowContainer.dataset.total = total;
        arrowContainer.dataset.targetX = targetPosition.x;
        arrowContainer.dataset.targetY = targetPosition.y;
        arrowContainer.dataset.targetZ = targetPosition.z;
        arrowContainer.dataset.isVertical = isVertical;

        const sceneEl = ARNav.Scene ? ARNav.Scene.getScene() : document.querySelector('a-scene');
        if (sceneEl) {
            sceneEl.appendChild(arrowContainer);
        }

        const positionFilter = new ARNav.Filter.Vector3Filter(config.positionSmoothing);
        const rotationFilter = new ARNav.Filter.EulerFilter(config.rotationSmoothing);
        
        positionFilter.filter(position.x, position.y, position.z);
        rotationFilter.filter(direction.x, direction.y, direction.z);

        return {
            element: arrowContainer,
            cone: arrowCone,
            shaft: arrowShaft,
            index: index,
            isVertical: isVertical,
            filters: {
                position: positionFilter,
                rotation: rotationFilter
            },
            targetPosition: targetPosition
        };
    }

    function createFloorLabel(waypoint, index, route) {
        const floorId = waypoint.floorId || (index < route.waypoints.length / 2 ? route.from.floorId : route.to.floorId);
        const floor = ARNav.MarkerRecognition ? 
            ARNav.MarkerRecognition.getFloorById(floorId) : 
            { name: `${floorId}楼`, color: '#00ff88' };

        if (!floor) return null;

        const labelContainer = document.createElement('a-entity');
        labelContainer.setAttribute('id', `floor-label-${index}`);
        labelContainer.setAttribute('position', `${waypoint.x} ${waypoint.y + 0.5} ${waypoint.z}`);

        const bgPlane = document.createElement('a-plane');
        bgPlane.setAttribute('width', '0.6');
        bgPlane.setAttribute('height', '0.3');
        bgPlane.setAttribute('color', floor.color);
        bgPlane.setAttribute('opacity', '0.8');
        bgPlane.setAttribute('position', '0 0 0');
        bgPlane.setAttribute('look-at', '[camera]');

        const labelText = document.createElement('a-text');
        labelText.setAttribute('value', floor.name);
        labelText.setAttribute('align', 'center');
        labelText.setAttribute('color', '#000');
        labelText.setAttribute('width', '0.5');
        labelText.setAttribute('position', '0 0 0.01');
        labelText.setAttribute('look-at', '[camera]');
        labelText.setAttribute('font', 'aileronsemibold');

        labelContainer.appendChild(bgPlane);
        labelContainer.appendChild(labelText);

        const sceneEl = ARNav.Scene ? ARNav.Scene.getScene() : document.querySelector('a-scene');
        if (sceneEl) {
            sceneEl.appendChild(labelContainer);
        }

        return {
            element: labelContainer,
            bgPlane: bgPlane,
            text: labelText,
            floor: floor,
            waypoint: waypoint
        };
    }

    function createFloorTransitionMarkers(route) {
        const transitionPoints = route.waypoints.filter(wp => wp.floorTransition && wp.transitionInfo);
        
        transitionPoints.forEach((wp, index) => {
            const marker = document.createElement('a-entity');
            marker.setAttribute('id', `floor-transition-${index}`);
            marker.setAttribute('position', `${wp.x} ${wp.y} ${wp.z}`);

            const base = document.createElement('a-cylinder');
            base.setAttribute('radius', '0.4');
            base.setAttribute('height', '0.1');
            base.setAttribute('color', '#ff6b00');
            base.setAttribute('position', '0 0 0');
            base.setAttribute('material', 'shader: flat; emissive: #ff6b00; emissiveIntensity: 0.5');

            const indicator = document.createElement('a-cone');
            indicator.setAttribute('radius-bottom', '0.2');
            indicator.setAttribute('radius-top', '0');
            indicator.setAttribute('height', '0.6');
            indicator.setAttribute('color', '#ffaa00');
            indicator.setAttribute('position', '0 0.3 0');
            indicator.setAttribute('material', 'shader: flat; emissive: #ffaa00; emissiveIntensity: 0.6');

            const infoBg = document.createElement('a-plane');
            infoBg.setAttribute('width', '1.2');
            infoBg.setAttribute('height', '0.5');
            infoBg.setAttribute('color', '#000');
            infoBg.setAttribute('opacity', '0.8');
            infoBg.setAttribute('position', '0 1 0');
            infoBg.setAttribute('look-at', '[camera]');

            const infoText = document.createElement('a-text');
            const transitionText = wp.transitionInfo ? 
                `${wp.transitionInfo.fromFloor}楼 → ${wp.transitionInfo.toFloor}楼\n${wp.transitionInfo.type === 'stairs' ? '楼梯' : '电梯'}` : 
                '楼层转换';
            infoText.setAttribute('value', transitionText);
            infoText.setAttribute('align', 'center');
            infoText.setAttribute('color', '#ff6b00');
            infoText.setAttribute('width', '1');
            infoText.setAttribute('position', '0 1 0.01');
            infoText.setAttribute('look-at', '[camera]');
            infoText.setAttribute('font', 'aileronsemibold');

            marker.appendChild(base);
            marker.appendChild(indicator);
            marker.appendChild(infoBg);
            marker.appendChild(infoText);

            marker.dataset.pulse = 'true';
            floorLabels.push({
                element: marker,
                type: 'transition',
                transitionInfo: wp.transitionInfo
            });

            const sceneEl = ARNav.Scene ? ARNav.Scene.getScene() : document.querySelector('a-scene');
            if (sceneEl) {
                sceneEl.appendChild(marker);
            }
        });
    }

    function createPathLine(waypoints) {
        const filteredPoints = waypoints.map(p => {
            const filtered = filters.pathLine.filter(p.x, p.y - 0.3, p.z);
            return `${filtered.x} ${filtered.y} ${filtered.z}`;
        }).join(' ');
        
        const pathLine = document.createElement('a-entity');
        pathLine.setAttribute('id', pathLineId);
        pathLine.setAttribute('line', `path: ${filteredPoints}; color: #00ff88; opacity: 0.6; strokeWidth: 0.05`);

        const sceneEl = ARNav.Scene ? ARNav.Scene.getScene() : document.querySelector('a-scene');
        if (sceneEl) {
            sceneEl.appendChild(pathLine);
        }

        return pathLine;
    }

    function createDestinationMarker(room) {
        const lastPos = room.position;
        const floor = ARNav.MarkerRecognition ? ARNav.MarkerRecognition.getFloorById(room.floorId) : { color: '#ff6b00' };
        const filteredPos = filters.destination.position.filter(lastPos.x, lastPos.y + 0.5, lastPos.z);
        
        const destination = document.createElement('a-entity');
        destination.setAttribute('id', destinationMarkerId);
        destination.setAttribute('position', `${filteredPos.x} ${filteredPos.y} ${filteredPos.z}`);

        const ring = document.createElement('a-torus');
        ring.setAttribute('radius', '0.5');
        ring.setAttribute('radius-tubular', '0.05');
        ring.setAttribute('color', floor.color);
        ring.setAttribute('rotation', '-90 0 0');
        ring.setAttribute('material', `shader: flat; emissive: ${floor.color}; emissiveIntensity: 0.5`);
        ring.setAttribute('id', 'destination-ring');

        const floorLabelBg = document.createElement('a-plane');
        floorLabelBg.setAttribute('width', '0.8');
        floorLabelBg.setAttribute('height', '0.3');
        floorLabelBg.setAttribute('color', floor.color);
        floorLabelBg.setAttribute('opacity', '0.9');
        floorLabelBg.setAttribute('position', '0 1.5 0');
        floorLabelBg.setAttribute('look-at', '[camera]');

        const floorLabelText = document.createElement('a-text');
        floorLabelText.setAttribute('value', `${floor.name} · ${room.name}`);
        floorLabelText.setAttribute('align', 'center');
        floorLabelText.setAttribute('color', '#000');
        floorLabelText.setAttribute('width', '0.7');
        floorLabelText.setAttribute('position', '0 1.5 0.01');
        floorLabelText.setAttribute('look-at', '[camera]');
        floorLabelText.setAttribute('font', 'aileronsemibold');

        const label = document.createElement('a-text');
        label.setAttribute('value', room.name);
        label.setAttribute('align', 'center');
        label.setAttribute('color', '#ffffff');
        label.setAttribute('width', '3');
        label.setAttribute('position', '0 1 0');
        label.setAttribute('look-at', '[camera]');

        const subLabel = document.createElement('a-text');
        subLabel.setAttribute('value', room.description);
        subLabel.setAttribute('align', 'center');
        subLabel.setAttribute('color', '#cccccc');
        subLabel.setAttribute('width', '3');
        subLabel.setAttribute('position', '0 0.75 0');
        subLabel.setAttribute('look-at', '[camera]');

        destination.appendChild(ring);
        destination.appendChild(floorLabelBg);
        destination.appendChild(floorLabelText);
        destination.appendChild(label);
        destination.appendChild(subLabel);

        const sceneEl = ARNav.Scene ? ARNav.Scene.getScene() : document.querySelector('a-scene');
        if (sceneEl) {
            sceneEl.appendChild(destination);
        }

        return destination;
    }

    function calculateLookAt(from, to) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dz = to.z - from.z;

        const yaw = Math.atan2(dx, dz) * (180 / Math.PI);
        const distanceXZ = Math.sqrt(dx * dx + dz * dz);
        const pitch = -Math.atan2(dy, distanceXZ) * (180 / Math.PI);

        return { x: pitch, y: yaw, z: 0 };
    }

    function updateArrowPositionsFromMarkers() {
        if (!currentRoute || !ARNav.MarkerRecognition) return;

        const fromRoom = currentRoute.from;
        const toRoom = currentRoute.to;

        const fromWorldPos = ARNav.MarkerRecognition.getFilteredWorldPosition(fromRoom.id);
        const toWorldPos = ARNav.MarkerRecognition.getFilteredWorldPosition(toRoom.id);

        if (!fromWorldPos || !toWorldPos) return;

        let waypoints;
        if (currentRoute.isCrossFloor) {
            waypoints = generateInterpolatedWaypointsWithFloor(fromWorldPos, toWorldPos, currentRoute);
        } else {
            waypoints = generateInterpolatedWaypoints(fromWorldPos, toWorldPos, currentRoute.waypoints.length);
        }
        
        arrows.forEach((arrow, index) => {
            if (index < waypoints.length - 1) {
                const currentWaypoint = waypoints[index];
                const nextWaypoint = waypoints[index + 1];
                
                const smoothedPos = arrow.filters.position.filter(
                    currentWaypoint.x,
                    currentWaypoint.y,
                    currentWaypoint.z
                );

                const rawRotation = calculateLookAt(currentWaypoint, nextWaypoint);
                const smoothedRot = arrow.filters.rotation.filter(
                    rawRotation.x,
                    rawRotation.y,
                    rawRotation.z
                );

                const baseY = smoothedPos.y;
                arrow.element.dataset.baseY = baseY;

                arrow.element.setAttribute('position', `${smoothedPos.x} ${baseY} ${smoothedPos.z}`);
                arrow.element.setAttribute('rotation', `${smoothedRot.x} ${smoothedRot.y} ${smoothedRot.z}`);
            }
        });

        updatePathLine(waypoints);
        updateDestinationMarker(toWorldPos, toRoom);
    }

    function generateInterpolatedWaypoints(fromPos, toPos, numPoints) {
        const waypoints = [];
        numPoints = Math.max(2, numPoints);

        for (let i = 0; i < numPoints; i++) {
            const t = i / (numPoints - 1);
            waypoints.push({
                x: fromPos.x + (toPos.x - fromPos.x) * t,
                y: fromPos.y + (toPos.y - fromPos.y) * t + 0.5,
                z: fromPos.z + (toPos.z - fromPos.z) * t,
                floorTransition: false
            });
        }

        return waypoints;
    }

    function generateInterpolatedWaypointsWithFloor(fromPos, toPos, route) {
        const floorMarkers = ARNav.MarkerRecognition.getFloorMarkers();
        const stairsMarker = floorMarkers.find(m => 
            m.type === 'stairs' && 
            m.connectsFloors && 
            m.connectsFloors.includes(route.from.floorId) && 
            m.connectsFloors.includes(route.to.floorId)
        );

        const waypoints = [];

        if (stairsMarker) {
            const stairsPos = stairsMarker.position;
            
            const segment1 = generateInterpolatedWaypoints(fromPos, stairsPos, 4);
            waypoints.push(...segment1.slice(0, -1));
            
            const fromFloor = ARNav.MarkerRecognition.getFloorById(route.from.floorId);
            const toFloor = ARNav.MarkerRecognition.getFloorById(route.to.floorId);
            const stairsFromPos = { x: stairsPos.x, y: fromFloor.yOffset, z: stairsPos.z };
            const stairsToPos = { x: stairsPos.x, y: toFloor.yOffset, z: stairsPos.z };
            
            for (let i = 0; i < 5; i++) {
                const t = i / 4;
                waypoints.push({
                    x: stairsFromPos.x + (stairsToPos.x - stairsFromPos.x) * t,
                    y: stairsFromPos.y + (stairsToPos.y - stairsFromPos.y) * t + 0.5,
                    z: stairsFromPos.z + (stairsToPos.z - stairsFromPos.z) * t,
                    floorTransition: t === 0,
                    vertical: true,
                    transitionInfo: t === 0 ? {
                        fromFloor: route.from.floorId,
                        toFloor: route.to.floorId,
                        type: 'stairs'
                    } : null
                });
            }
            
            const finalStairsPos = { x: stairsPos.x, y: stairsToPos.y + 0.5, z: stairsPos.z };
            const segment2 = generateInterpolatedWaypoints(finalStairsPos, toPos, 4);
            waypoints.push(...segment2);
        } else {
            waypoints.push(...generateInterpolatedWaypoints(fromPos, toPos, 10));
        }

        return waypoints;
    }

    function updatePathLine(waypoints) {
        const pathLine = document.getElementById(pathLineId);
        if (!pathLine) return;

        const filteredPoints = waypoints.map(p => {
            const filtered = filters.pathLine.filter(p.x, p.y - 0.3, p.z);
            return `${filtered.x} ${filtered.y} ${filtered.z}`;
        }).join(' ');

        pathLine.setAttribute('line', `path: ${filteredPoints}; color: #00ff88; opacity: 0.6; strokeWidth: 0.05`);
    }

    function updateDestinationMarker(position, room) {
        const destination = document.getElementById(destinationMarkerId);
        if (!destination) return;

        const targetY = position.y + 0.5;
        const filteredPos = filters.destination.position.filter(position.x, targetY, position.z);
        
        destination.setAttribute('position', `${filteredPos.x} ${filteredPos.y} ${filteredPos.z}`);
    }

    function startAnimation() {
        if (isAnimating) return;
        isAnimating = true;

        let time = 0;
        let frameCount = 0;

        function animate() {
            time += 0.05;
            frameCount++;

            if (frameCount % 2 === 0) {
                updateArrowPositionsFromMarkers();
            }

            if (config.arrowAnimationEnabled) {
                arrows.forEach((arrow, index) => {
                    const baseY = parseFloat(arrow.element.dataset.baseY);
                    const offset = Math.sin(time * 2 + index * 0.5) * 0.1;
                    const currentPos = arrow.element.getAttribute('position');
                    const newY = baseY + offset;
                    
                    arrow.element.setAttribute('position', `${currentPos.x} ${newY} ${currentPos.z}`);

                    const baseColor = arrow.isVertical ? '#ff6b00' : '#00ff00';
                    const intensity = 0.3 + Math.sin(time * 3 + index) * 0.2;
                    arrow.cone.setAttribute('material', `emissive: ${baseColor}; emissiveIntensity: ${intensity}`);
                });

                const ring = document.getElementById('destination-ring');
                if (ring) {
                    const rawScale = 1 + Math.sin(time * 2) * 0.1;
                    const scale = filters.destination.ringScale.filter(rawScale);
                    ring.setAttribute('scale', `${scale} ${scale} ${scale}`);
                    
                    const floor = currentRoute ? ARNav.MarkerRecognition.getFloorById(currentRoute.to.floorId) : { color: '#ff6b00' };
                    const ringIntensity = 0.3 + Math.sin(time * 3) * 0.3;
                    ring.setAttribute('material', `emissive: ${floor.color}; emissiveIntensity: ${ringIntensity}`);
                }

                floorLabels.forEach((label, index) => {
                    if (label.type === 'transition') {
                        const element = label.element;
                        const pulseScale = 1 + Math.sin(time * 3 + index) * 0.1;
                        const cones = element.querySelectorAll('a-cone');
                        cones.forEach(cone => {
                            cone.setAttribute('scale', `${pulseScale} ${pulseScale} ${pulseScale}`);
                        });
                    }
                });
            }

            if (isAnimating) {
                animationFrameId = requestAnimationFrame(animate);
            }
        }

        animate();
    }

    function stopAnimation() {
        isAnimating = false;
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
    }

    function clearNavigation() {
        stopAnimation();

        arrows.forEach(arrow => {
            if (arrow.filters) {
                arrow.filters.position.reset();
                arrow.filters.rotation.reset();
            }
            if (arrow.element && arrow.element.parentNode) {
                arrow.element.parentNode.removeChild(arrow.element);
            }
        });
        arrows.length = 0;

        floorLabels.forEach(label => {
            if (label.element && label.element.parentNode) {
                label.element.parentNode.removeChild(label.element);
            }
        });
        floorLabels.length = 0;

        if (filters.pathLine) filters.pathLine.reset();
        if (filters.destination) {
            filters.destination.position.reset();
            filters.destination.ringScale.reset();
        }

        const pathLine = document.getElementById(pathLineId);
        if (pathLine && pathLine.parentNode) {
            pathLine.parentNode.removeChild(pathLine);
        }

        const destination = document.getElementById(destinationMarkerId);
        if (destination && destination.parentNode) {
            destination.parentNode.removeChild(destination);
        }

        currentRoute = null;
        console.log('[ARNav.NavigationArrow] Navigation cleared with floor labels');
    }

    function updateNavigation(route) {
        clearNavigation();
        showNavigation(route);
    }

    function setSmoothingParameters(positionAlpha, rotationAlpha) {
        if (positionAlpha !== undefined) {
            config.positionSmoothing = Math.max(0.01, Math.min(1.0, positionAlpha));
            arrows.forEach(arrow => {
                if (arrow.filters) {
                    arrow.filters.position.setAlpha(config.positionSmoothing);
                }
            });
            if (filters.pathLine) filters.pathLine.setAlpha(config.positionSmoothing);
            if (filters.destination) filters.destination.position.setAlpha(config.positionSmoothing);
        }
        if (rotationAlpha !== undefined) {
            config.rotationSmoothing = Math.max(0.01, Math.min(1.0, rotationAlpha));
            arrows.forEach(arrow => {
                if (arrow.filters) {
                    arrow.filters.rotation.setAlpha(config.rotationSmoothing);
                }
            });
        }
        console.log(`[ARNav.NavigationArrow] Smoothing updated - Position: ${config.positionSmoothing}, Rotation: ${config.rotationSmoothing}`);
    }

    function getConfig() {
        return { ...config };
    }

    return {
        showNavigation,
        clearNavigation,
        updateNavigation,
        setSmoothingParameters,
        getConfig
    };
})();
