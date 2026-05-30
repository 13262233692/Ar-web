window.ARNav = window.ARNav || {};

ARNav.Filter = (function() {
    const DEFAULT_ALPHA_POSITION = 0.15;
    const DEFAULT_ALPHA_ROTATION = 0.12;
    const DEFAULT_ALPHA_QUATERNION = 0.15;
    const MIN_MOVEMENT_THRESHOLD = 0.001;
    const MAX_HISTORY_SIZE = 10;

    class LowPassFilter {
        constructor(alpha = 0.15) {
            this.alpha = alpha;
            this.previousValue = null;
            this.history = [];
        }

        filter(currentValue) {
            if (this.previousValue === null) {
                this.previousValue = currentValue;
                this.addToHistory(currentValue);
                return currentValue;
            }

            const filtered = this.previousValue * (1 - this.alpha) + currentValue * this.alpha;
            
            if (Math.abs(filtered - currentValue) < MIN_MOVEMENT_THRESHOLD) {
                this.previousValue = currentValue;
                this.addToHistory(currentValue);
                return currentValue;
            }

            this.previousValue = filtered;
            this.addToHistory(filtered);
            return filtered;
        }

        addToHistory(value) {
            this.history.push(value);
            if (this.history.length > MAX_HISTORY_SIZE) {
                this.history.shift();
            }
        }

        getAverage() {
            if (this.history.length === 0) return 0;
            return this.history.reduce((a, b) => a + b, 0) / this.history.length;
        }

        reset() {
            this.previousValue = null;
            this.history = [];
        }

        setAlpha(alpha) {
            this.alpha = Math.max(0.01, Math.min(1.0, alpha));
        }
    }

    class Vector3Filter {
        constructor(alpha = DEFAULT_ALPHA_POSITION) {
            this.xFilter = new LowPassFilter(alpha);
            this.yFilter = new LowPassFilter(alpha);
            this.zFilter = new LowPassFilter(alpha);
        }

        filter(x, y, z) {
            return {
                x: this.xFilter.filter(x),
                y: this.yFilter.filter(y),
                z: this.zFilter.filter(z)
            };
        }

        filterVector(vec) {
            return this.filter(vec.x, vec.y, vec.z);
        }

        reset() {
            this.xFilter.reset();
            this.yFilter.reset();
            this.zFilter.reset();
        }

        setAlpha(alpha) {
            this.xFilter.setAlpha(alpha);
            this.yFilter.setAlpha(alpha);
            this.zFilter.setAlpha(alpha);
        }
    }

    class EulerFilter {
        constructor(alpha = DEFAULT_ALPHA_ROTATION) {
            this.xFilter = new LowPassFilter(alpha);
            this.yFilter = new LowPassFilter(alpha);
            this.zFilter = new LowPassFilter(alpha);
        }

        filter(x, y, z) {
            return {
                x: this.wrapAngleFilter(this.xFilter, x),
                y: this.wrapAngleFilter(this.yFilter, y),
                z: this.wrapAngleFilter(this.zFilter, z)
            };
        }

        wrapAngleFilter(filter, angle) {
            if (filter.previousValue !== null) {
                let diff = angle - filter.previousValue;
                while (diff > 180) diff -= 360;
                while (diff < -180) diff += 360;
                angle = filter.previousValue + diff;
            }
            return filter.filter(angle);
        }

        filterEuler(euler) {
            return this.filter(euler.x, euler.y, euler.z);
        }

        reset() {
            this.xFilter.reset();
            this.yFilter.reset();
            this.zFilter.reset();
        }

        setAlpha(alpha) {
            this.xFilter.setAlpha(alpha);
            this.yFilter.setAlpha(alpha);
            this.zFilter.setAlpha(alpha);
        }
    }

    class QuaternionFilter {
        constructor(alpha = DEFAULT_ALPHA_QUATERNION) {
            this.alpha = alpha;
            this.previousQuat = null;
        }

        filter(x, y, z, w) {
            if (this.previousQuat === null) {
                this.previousQuat = { x, y, z, w };
                return { x, y, z, w };
            }

            let dot = x * this.previousQuat.x + 
                      y * this.previousQuat.y + 
                      z * this.previousQuat.z + 
                      w * this.previousQuat.w;

            let sign = 1;
            if (dot < 0) {
                sign = -1;
            }

            const filtered = {
                x: this.previousQuat.x * (1 - this.alpha) + x * sign * this.alpha,
                y: this.previousQuat.y * (1 - this.alpha) + y * sign * this.alpha,
                z: this.previousQuat.z * (1 - this.alpha) + z * sign * this.alpha,
                w: this.previousQuat.w * (1 - this.alpha) + w * sign * this.alpha
            };

            const length = Math.sqrt(
                filtered.x * filtered.x + 
                filtered.y * filtered.y + 
                filtered.z * filtered.z + 
                filtered.w * filtered.w
            );

            filtered.x /= length;
            filtered.y /= length;
            filtered.z /= length;
            filtered.w /= length;

            this.previousQuat = filtered;
            return filtered;
        }

        filterQuaternion(quat) {
            return this.filter(quat.x, quat.y, quat.z, quat.w);
        }

        reset() {
            this.previousQuat = null;
        }

        setAlpha(alpha) {
            this.alpha = Math.max(0.01, Math.min(1.0, alpha));
        }
    }

    class MarkerPoseFilter {
        constructor() {
            this.positionFilter = new Vector3Filter(DEFAULT_ALPHA_POSITION);
            this.rotationFilter = new EulerFilter(DEFAULT_ALPHA_ROTATION);
            this.quaternionFilter = new QuaternionFilter(DEFAULT_ALPHA_QUATERNION);
            this.isInitialized = false;
            this.consecutiveLostFrames = 0;
            this.maxLostFrames = 5;
        }

        filterPose(position, rotation) {
            this.consecutiveLostFrames = 0;
            
            if (!this.isInitialized) {
                this.isInitialized = true;
                this.positionFilter.filterVector(position);
                this.rotationFilter.filterEuler(rotation);
                return { position, rotation };
            }

            return {
                position: this.positionFilter.filterVector(position),
                rotation: this.rotationFilter.filterEuler(rotation)
            };
        }

        filterObject3DPose(object3D) {
            this.consecutiveLostFrames = 0;

            const worldPos = new THREE.Vector3();
            object3D.getWorldPosition(worldPos);

            const worldQuat = new THREE.Quaternion();
            object3D.getWorldQuaternion(worldQuat);

            if (!this.isInitialized) {
                this.isInitialized = true;
                this.positionFilter.filter(worldPos.x, worldPos.y, worldPos.z);
                this.quaternionFilter.filter(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);
                return {
                    position: { x: worldPos.x, y: worldPos.y, z: worldPos.z },
                    quaternion: { x: worldQuat.x, y: worldQuat.y, z: worldQuat.z, w: worldQuat.w }
                };
            }

            const filteredPos = this.positionFilter.filter(worldPos.x, worldPos.y, worldPos.z);
            const filteredQuat = this.quaternionFilter.filter(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);

            return {
                position: filteredPos,
                quaternion: filteredQuat
            };
        }

        onMarkerLost() {
            this.consecutiveLostFrames++;
            if (this.consecutiveLostFrames >= this.maxLostFrames) {
                this.reset();
            }
        }

        reset() {
            this.positionFilter.reset();
            this.rotationFilter.reset();
            this.quaternionFilter.reset();
            this.isInitialized = false;
            this.consecutiveLostFrames = 0;
        }

        setPositionAlpha(alpha) {
            this.positionFilter.setAlpha(alpha);
        }

        setRotationAlpha(alpha) {
            this.rotationFilter.setAlpha(alpha);
            this.quaternionFilter.setAlpha(alpha);
        }
    }

    const filterInstances = new Map();

    function getOrCreateFilter(id) {
        if (!filterInstances.has(id)) {
            filterInstances.set(id, new MarkerPoseFilter());
        }
        return filterInstances.get(id);
    }

    function removeFilter(id) {
        filterInstances.delete(id);
    }

    function resetAllFilters() {
        filterInstances.forEach(filter => filter.reset());
    }

    return {
        LowPassFilter,
        Vector3Filter,
        EulerFilter,
        QuaternionFilter,
        MarkerPoseFilter,
        getOrCreateFilter,
        removeFilter,
        resetAllFilters,
        DEFAULT_ALPHA_POSITION,
        DEFAULT_ALPHA_ROTATION,
        DEFAULT_ALPHA_QUATERNION
    };
})();
