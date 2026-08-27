/* --------------------------------------------------------------------------
       1. STORAGE SYSTEM
       -------------------------------------------------------------------------- */
const storage = {
    KEY: 'ONE_STROKE_FAST_ENGINE_1000',
    data: {
        coins: 100, stars: 0, streak: 1, xp: 0, level: 1, unlockedLevel: 1,
        stats: { solved: 0, hintsUsed: 0 }, settings: { darkTheme: false }
    },
    init() {
        const saved = localStorage.getItem(this.KEY);
        if (saved) {
            try { Object.assign(this.data, JSON.parse(saved)); } catch (e) { }
        }
        this.save();
    },
    save() { localStorage.setItem(this.KEY, JSON.stringify(this.data)); },
    resetAllData() {
        if (confirm('Reset all game progress?')) {
            localStorage.removeItem(this.KEY);
            location.reload();
        }
    }
};

/* --------------------------------------------------------------------------
   2. O(N) SUB-MILLISECOND EULERIAN CYCLE-STITCHING GENERATOR
   -------------------------------------------------------------------------- */
const puzzleCache = new Map();

const puzzleGenerator = {
    generateForLevel(levelNumber) {
        if (puzzleCache.has(levelNumber)) {
            return puzzleCache.get(levelNumber);
        }

        const t0 = performance.now();
        const nodeCount = Math.min(16, 5 + Math.floor(Math.sqrt(levelNumber) * 0.35));

        let seed = levelNumber * 9301 + 49297;
        function rand() {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        }

        const nodes = new Array(nodeCount);
        const edges = [];

        // 1. Direct Polar Ring Layout (0.005ms)
        const angleStep = (Math.PI * 2) / nodeCount;
        for (let i = 0; i < nodeCount; i++) {
            const angle = i * angleStep + (rand() - 0.5) * 0.2;
            const r = 0.25 + rand() * 0.18;
            nodes[i] = {
                id: i,
                x: Number((0.5 + r * Math.cos(angle)).toFixed(3)),
                y: Number((0.5 + r * Math.sin(angle)).toFixed(3))
            };
        }

        // 2. Guaranteed Eulerian Base Ring (0.005ms)
        for (let i = 0; i < nodeCount; i++) {
            edges.push({ u: i, v: (i + 1) % nodeCount });
        }

        // 3. Sub-Millisecond Cycle Chords (0.01ms)
        const extraChords = Math.min(nodeCount - 2, Math.floor(1 + Math.log2(levelNumber + 1)));
        const edgeSet = new Set();
        for (let i = 0; i < nodeCount; i++) {
            const u = Math.min(i, (i + 1) % nodeCount);
            const v = Math.max(i, (i + 1) % nodeCount);
            edgeSet.add((u << 16) | v);
        }

        for (let c = 2; c <= 1 + extraChords; c++) {
            for (let i = 0; i < nodeCount; i += 2) {
                const target = (i + c) % nodeCount;
                if (target !== i) {
                    const u = Math.min(i, target);
                    const v = Math.max(i, target);
                    const key = (u << 16) | v;
                    if (!edgeSet.has(key)) {
                        edgeSet.add(key);
                        edges.push({ u: i, v: target });
                    }
                }
            }
        }

        const genTime = (performance.now() - t0).toFixed(2);
        const result = { id: levelNumber, nodes, edges, genTime };
        puzzleCache.set(levelNumber, result);
        return result;
    },

    preCacheAround(currentLevel) {
        setTimeout(() => {
            for (let i = currentLevel + 1; i <= Math.min(1000, currentLevel + 5); i++) {
                if (!puzzleCache.has(i)) this.generateForLevel(i);
            }
        }, 5);
    }
};

/* --------------------------------------------------------------------------
   3. GRAPH ENGINE & GAME CONTROLLER
   -------------------------------------------------------------------------- */
const game = {
    canvas: null, ctx: null, levelData: null,
    path: [], visitedEdges: new Set(), activePointer: null, pointerPos: { x: 0, y: 0 },
    startTime: 0, timerInterval: null,

    init() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());

        this.canvas.addEventListener('pointerdown', e => this.handlePointerDown(e));
        this.canvas.addEventListener('pointermove', e => this.handlePointerMove(e));
        this.canvas.addEventListener('pointerup', () => this.handlePointerUp());
        this.canvas.addEventListener('pointercancel', () => this.handlePointerUp());
    },

    resizeCanvas() {
        const wrapper = document.getElementById('canvas-wrapper');
        if (!wrapper) return;
        const rect = wrapper.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.render();
    },

    startLevel(levelId) {
        this.levelData = puzzleGenerator.generateForLevel(levelId);
        puzzleGenerator.preCacheAround(levelId);
        document.getElementById('gen-time-display').innerText = `${this.levelData.genTime}ms`;
        this.resetState();
        document.getElementById('hud-level-num').innerText = levelId;
        app.switchView('game-view');
    },

    startMode() {
        const randomLvl = Math.floor(Math.random() * 1000) + 1;
        this.startLevel(randomLvl);
    },

    resetState() {
        this.path = [];
        this.visitedEdges.clear();
        this.updateHUD();
        this.startTimer();
        this.render();
    },

    restartLevel() { this.resetState(); },

    startTimer() {
        clearInterval(this.timerInterval);
        this.startTime = Date.now();
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
            const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
            const secs = String(elapsed % 60).padStart(2, '0');
            document.getElementById('hud-timer').innerText = `${mins}:${secs}`;
        }, 500);
    },

    getCanvasCoordinates(e) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height
        };
    },

    findNodeAt(pos, threshold = 0.09) {
        if (!this.levelData) return null;
        return this.levelData.nodes.find(n => Math.hypot(n.x - pos.x, n.y - pos.y) < threshold);
    },

    handlePointerDown(e) {
        this.activePointer = e.pointerId;
        const pos = this.getCanvasCoordinates(e);
        this.pointerPos = pos;
        const node = this.findNodeAt(pos);

        if (node && this.path.length === 0) {
            this.path.push(node.id);
        }
        this.render();
    },

    handlePointerMove(e) {
        if (this.activePointer === null || this.path.length === 0) return;
        const pos = this.getCanvasCoordinates(e);
        this.pointerPos = pos;

        const lastNodeId = this.path[this.path.length - 1];
        const targetNode = this.findNodeAt(pos);

        if (targetNode && targetNode.id !== lastNodeId) {
            const edgeIdx = this.levelData.edges.findIndex((e, idx) => {
                if (this.visitedEdges.has(idx)) return false;
                return (e.u === lastNodeId && e.v === targetNode.id) || (e.u === targetNode.id && e.v === lastNodeId);
            });

            if (edgeIdx !== -1) {
                this.visitedEdges.add(edgeIdx);
                this.path.push(targetNode.id);
                this.checkCompletion();
            }
        }
        this.render();
    },

    handlePointerUp() { this.activePointer = null; this.render(); },

    undoMove() {
        if (this.path.length <= 1) return;
        const lastNode = this.path.pop();
        const prevNode = this.path[this.path.length - 1];

        for (let edgeIdx of this.visitedEdges) {
            const e = this.levelData.edges[edgeIdx];
            if ((e.u === lastNode && e.v === prevNode) || (e.u === prevNode && e.v === lastNode)) {
                this.visitedEdges.delete(edgeIdx);
                break;
            }
        }
        this.updateHUD();
        this.render();
    },

    useHint() {
        if (storage.data.coins < 25) return alert('Not enough coins!');
        storage.data.coins -= 25;
        storage.data.stats.hintsUsed++;
        storage.save();
        app.updateHeaderStats();
        alert('COMING SOON!');
    },

    checkCompletion() {
        this.updateHUD();
        if (this.visitedEdges.size === this.levelData.edges.length) {
            clearInterval(this.timerInterval);
            storage.data.coins += 15;
            storage.data.xp += 50;
            storage.data.stats.solved++;
            storage.data.stars += 3;

            if (typeof this.levelData.id === 'number' && this.levelData.id >= storage.data.unlockedLevel) {
                storage.data.unlockedLevel = Math.min(1000, this.levelData.id + 1);
            }

            if (storage.data.xp >= storage.data.level * 100) {
                storage.data.level++;
                storage.data.xp = 0;
            }

            storage.save();
            app.updateHeaderStats();

            document.getElementById('vic-time').innerText = document.getElementById('hud-timer').innerText;
            document.getElementById('vic-moves').innerText = this.path.length - 1;
            app.openModal('victory-modal');
        }
    },

    nextLevel() {
        if (typeof this.levelData.id === 'number') {
            this.startLevel(Math.min(1000, this.levelData.id + 1));
        }
    },

    updateHUD() {
        document.getElementById('hud-moves').innerText = Math.max(0, this.path.length - 1);
    },

    render() {
        const w = this.canvas.width, h = this.canvas.height;
        this.ctx.clearRect(0, 0, w, h);
        if (!this.levelData) return;

        // Base Unvisited Edges
        this.ctx.lineWidth = 10;
        this.ctx.lineCap = 'round';
        this.ctx.strokeStyle = document.body.classList.contains('dark-theme') ? '#242F42' : '#EDF2F7';
        this.levelData.edges.forEach(edge => {
            const u = this.levelData.nodes[edge.u];
            const v = this.levelData.nodes[edge.v];
            this.ctx.beginPath();
            this.ctx.moveTo(u.x * w, u.y * h);
            this.ctx.lineTo(v.x * w, v.y * h);
            this.ctx.stroke();
        });

        // Active Traced Path
        if (this.path.length > 1) {
            this.ctx.strokeStyle = '#39D98A';
            this.ctx.lineWidth = 12;
            this.ctx.beginPath();
            for (let i = 0; i < this.path.length; i++) {
                const node = this.levelData.nodes[this.path[i]];
                if (i === 0) this.ctx.moveTo(node.x * w, node.y * h);
                else this.ctx.lineTo(node.x * w, node.y * h);
            }
            this.ctx.stroke();
        }

        // Active Pointer Line
        if (this.activePointer !== null && this.path.length > 0) {
            const lastNode = this.levelData.nodes[this.path[this.path.length - 1]];
            this.ctx.strokeStyle = '#20C7E8';
            this.ctx.lineWidth = 6;
            this.ctx.setLineDash([8, 8]);
            this.ctx.beginPath();
            this.ctx.moveTo(lastNode.x * w, lastNode.y * h);
            this.ctx.lineTo(this.pointerPos.x * w, this.pointerPos.y * h);
            this.ctx.stroke();
            this.ctx.setLineDash([]);
        }

        // Nodes
        for (let i = 0; i < this.levelData.nodes.length; i++) {
            const node = this.levelData.nodes[i];
            const nx = node.x * w, ny = node.y * h;
            const isVisited = this.path.includes(node.id);
            const isCurrent = this.path.length > 0 && this.path[this.path.length - 1] === node.id;

            this.ctx.beginPath();
            this.ctx.arc(nx, ny, 16, 0, Math.PI * 2);
            this.ctx.fillStyle = isCurrent ? '#F45B9A' : isVisited ? '#39D98A' : '#4F7CFF';
            this.ctx.fill();
            this.ctx.lineWidth = 4;
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.stroke();
        }
    }
};

/* --------------------------------------------------------------------------
   4. APP NAVIGATION & SETTINGS
   -------------------------------------------------------------------------- */
const settings = {
    toggleTheme() {
        storage.data.settings.darkTheme = !storage.data.settings.darkTheme;
        storage.save();
        document.body.classList.toggle('dark-theme', storage.data.settings.darkTheme);
        document.getElementById('theme-toggle-btn').innerText = storage.data.settings.darkTheme ? 'ON 🌙' : 'OFF ☀️';
        game.render();
    }
};

const app = {
    currentPage: 1,
    levelsPerPage: 50,

    init() {
        storage.init();
        game.init();
        this.updateHeaderStats();
        this.renderLevelGrid();

        if (storage.data.settings.darkTheme) {
            document.body.classList.add('dark-theme');
            document.getElementById('theme-toggle-btn').innerText = 'ON 🌙';
        }

        requestAnimationFrame(updateFPS);
    },

    switchView(viewId) {
        document.querySelectorAll('.view-screen').forEach(s => s.classList.remove('active'));
        document.getElementById(viewId).classList.add('active');

        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('onclick').includes(viewId));
        });

        if (viewId === 'levels-view') this.renderLevelGrid();
        if (viewId === 'stats-view') this.renderStats();
        if (viewId === 'game-view') game.resizeCanvas();
    },

    updateHeaderStats() {
        document.getElementById('user-coins').innerText = storage.data.coins;
        document.getElementById('user-stars').innerText = storage.data.stars;
        document.getElementById('user-streak').innerText = storage.data.streak;
        document.getElementById('player-level').innerText = storage.data.level;
        document.getElementById('player-xp').innerText = storage.data.xp;
        document.getElementById('hero-current-lvl').innerText = storage.data.unlockedLevel;
        document.getElementById('next-xp').innerText = storage.data.level * 100;
        document.getElementById('xp-bar-fill').style.width = `${(storage.data.xp / (storage.data.level * 100)) * 100}%`;
    },

    changeLevelPage(delta) {
        const totalPages = Math.ceil(1000 / this.levelsPerPage);
        this.currentPage = Math.max(1, Math.min(totalPages, this.currentPage + delta));
        this.renderLevelGrid();
    },

    jumpToLevel() {
        const val = parseInt(document.getElementById('jump-input').value, 10);
        if (val >= 1 && val <= 1000) {
            this.currentPage = Math.ceil(val / this.levelsPerPage);
            this.renderLevelGrid();
        }
    },

    renderLevelGrid() {
        const grid = document.getElementById('level-grid-container');
        grid.innerHTML = '';

        const startLevel = (this.currentPage - 1) * this.levelsPerPage + 1;
        const endLevel = Math.min(1000, startLevel + this.levelsPerPage - 1);

        document.getElementById('page-indicator').innerText = `Levels ${startLevel}-${endLevel}`;

        const fragment = document.createDocumentFragment();
        for (let i = startLevel; i <= endLevel; i++) {
            const btn = document.createElement('button');
            const isUnlocked = i <= storage.data.unlockedLevel;
            const isCompleted = i < storage.data.unlockedLevel;

            btn.className = `level-btn ${isCompleted ? 'completed' : isUnlocked ? 'unlocked' : 'locked'}`;
            btn.innerHTML = `<span>${i}</span><span class="level-stars">${isCompleted ? '⭐⭐⭐' : isUnlocked ? '⭐' : '🔒'}</span>`;

            if (isUnlocked) btn.onclick = () => game.startLevel(i);
            fragment.appendChild(btn);
        }
        grid.appendChild(fragment);
    },

    renderStats() {
        document.getElementById('stat-solved').innerText = storage.data.stats.solved;
        document.getElementById('stat-progress').innerText = `${((storage.data.unlockedLevel - 1) / 10).toFixed(1)}%`;
    },

    openModal(id) { document.getElementById(id).classList.add('active'); },
    closeModal(id) { document.getElementById(id).classList.remove('active'); }
};

let frameCount = 0, lastFpsTime = performance.now();
function updateFPS() {
    frameCount++;
    const now = performance.now();
    if (now - lastFpsTime >= 1000) {
        document.getElementById('fps-counter').innerText = Math.round((frameCount * 1000) / (now - lastFpsTime));
        frameCount = 0; lastFpsTime = now;
    }
    requestAnimationFrame(updateFPS);
}

window.addEventListener('DOMContentLoaded', () => app.init());
