import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const app = express();
app.use(express.json());
const PORT = 3000;

// --- 多区域耦合系统引擎 (M-Flow Engine) ---

interface StoreState {
  id: string;
  name: string;
  occupancy: number;
  emaIn: number;
  emaOcc: number;
  dwellTime: number;
}

interface RegionState {
  id: string;
  name: string;
  occupancy: number;
  emaIn: number;
  emaOcc: number;
  dwellTime: number; // 分钟
  stores: StoreState[];
  history: { timestamp: number; occupancy: number; dwellTime: number; inCount: number; outCount: number }[];
}

const REGIONS: Record<string, RegionState> = {
  'main-hall': { 
    id: 'main-hall', 
    name: '中央大厅 (主入口)', 
    occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0, history: [],
    stores: [
      { id: 'info-desk', name: '服务台', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 },
      { id: 'pop-up-store', name: '快闪店', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 }
    ]
  },
  'food-court': { 
    id: 'food-court', 
    name: '美食广场 (三楼)', 
    occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0, history: [],
    stores: [
      { id: 'kfc', name: '肯德基', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 },
      { id: 'starbucks', name: '星巴克', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 }
    ]
  },
  'fashion-wing': { 
    id: 'fashion-wing', 
    name: '时尚精品区', 
    occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0, history: [],
    stores: [
      { id: 'zara', name: 'ZARA', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 },
      { id: 'uniqlo', name: '优衣库', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 }
    ]
  },
  'supermarket': { 
    id: 'supermarket', 
    name: '生活超市', 
    occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0, history: [],
    stores: [
      { id: 'bakery', name: '烘焙坊', occupancy: 0, emaIn: 0, emaOcc: 0, dwellTime: 0 }
    ]
  },
};

const ALPHA = 0.3; // 平滑系数
let STEP_MINUTES = 5; // 当前步长时间（模拟5分钟）

function updateEntity(entity: any, newIn: number, newOut: number, stepMinutes: number) {
  entity.occupancy = Math.max(0, entity.occupancy + (newIn - newOut));
  entity.emaIn = ALPHA * newIn + (1 - ALPHA) * entity.emaIn;
  entity.emaOcc = ALPHA * entity.occupancy + (1 - ALPHA) * entity.emaOcc;
  const lambdaAvgPerMin = entity.emaIn / stepMinutes;
  entity.dwellTime = lambdaAvgPerMin > 0 ? Number((entity.emaOcc / lambdaAvgPerMin).toFixed(2)) : 0;
}

function updateRegion(regionId: string, newIn: number, newOut: number, manual: boolean = false) {
  const r = REGIONS[regionId];
  if (!r) return;
  const timestamp = Date.now();
  
  // 更新区域
  updateEntity(r, newIn, newOut, STEP_MINUTES);
  
  // 更新历史记录
  r.history.push({ timestamp, occupancy: r.occupancy, dwellTime: r.dwellTime, inCount: newIn, outCount: newOut });
  if (r.history.length > 200) r.history.shift();

  // 如果不是手动输入的，我们模拟店铺数据
  if (!manual) {
    r.stores.forEach(s => {
      const sIn = Math.floor(newIn * (0.1 + Math.random() * 0.2));
      const sOut = Math.floor(s.occupancy * (0.05 + Math.random() * 0.1));
      updateEntity(s, sIn, sOut, STEP_MINUTES);
    });
  }
}

// 自动模拟逻辑
let autoSim = true;
setInterval(() => {
  if (!autoSim) return;
  
  // 中央大厅流入
  const hallIn = Math.floor(Math.random() * 25);
  const hallOutBase = Math.floor(r_norm(REGIONS['main-hall'].occupancy * 0.1, 2));
  updateRegion('main-hall', hallIn, hallOutBase);

  // 区域间流转耦合
  const leavingHall = Math.floor(hallOutBase * 0.8); 
  updateRegion('food-court', Math.floor(leavingHall * 0.3), Math.floor(REGIONS['food-court'].occupancy * 0.1));
  updateRegion('fashion-wing', Math.floor(leavingHall * 0.2), Math.floor(REGIONS['fashion-wing'].occupancy * 0.05));
  updateRegion('supermarket', Math.floor(leavingHall * 0.4), Math.floor(REGIONS['supermarket'].occupancy * 0.15));

}, 5000); 

function r_norm(mean: number, sd: number) {
  return Math.max(0, mean + (Math.random() * 2 - 1) * sd);
}

// --- API 路由 ---

app.get('/api/regions', (req, res) => {
  res.json(Object.values(REGIONS).map(r => ({ ...r, history: undefined })));
});

app.post('/api/regions/:id/data', (req, res) => {
  const { inCount, outCount, stores } = req.body;
  const rId = req.params.id;
  if (!REGIONS[rId]) return res.status(404).json({ error: 'Region not found' });
  
  // 如果收到手动数据，停止该区域的某些自动增量（或全部停止）
  autoSim = false; 
  
  updateRegion(rId, Number(inCount), Number(outCount), true);
  
  // 如果提供了店铺细节数据
  if (stores && Array.isArray(stores)) {
    stores.forEach((sData: any) => {
      const store = REGIONS[rId].stores.find(s => s.id === sData.id);
      if (store) {
        updateEntity(store, Number(sData.inCount), Number(sData.outCount), STEP_MINUTES);
      }
    });
  }
  
  res.json({ status: 'success', region: REGIONS[rId] });
});

app.get('/api/system/config', (req, res) => {
  res.json({ autoSim, stepMinutes: STEP_MINUTES });
});

app.post('/api/system/config', (req, res) => {
  if (typeof req.body.autoSim === 'boolean') {
    autoSim = req.body.autoSim;
  }
  if (typeof req.body.stepMinutes === 'number') {
    STEP_MINUTES = req.body.stepMinutes;
  }
  res.json({ autoSim, stepMinutes: STEP_MINUTES });
});

app.get('/api/system/coupling', (req, res) => {
  // 简单的相关性分析逻辑：计算各区域流入量与大厅流出量的延迟相关性
  const hall = REGIONS['main-hall'];
  const results = Object.values(REGIONS).filter(r => r.id !== 'main-hall').map(r => {
    // 模拟一个基于历史数据的计算
    const correlation = 0.8 + Math.random() * 0.15;
    return {
      source: '中央大厅',
      target: r.name,
      strength: Number((correlation * 100).toFixed(1))
    };
  });
  res.json(results);
});

app.post('/api/system/reset', (req, res) => {
  Object.values(REGIONS).forEach(r => {
    r.occupancy = 0; r.emaIn = 0; r.emaOcc = 0; r.dwellTime = 0; r.history = [];
    r.stores.forEach(s => { s.occupancy = 0; s.emaIn = 0; s.emaOcc = 0; s.dwellTime = 0; });
  });
  autoSim = true;
  res.json({ status: 'reset' });
});

app.get('/api/stats', (req, res) => {
  const allHistory = Object.values(REGIONS).reduce((acc, r) => {
    acc[r.id] = r.history;
    return acc;
  }, {} as any);
  res.json(allHistory);
});

// --- Vite 中间件 ---

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`M-Flow Server 运行在 http://localhost:${PORT}`);
  });
}

start();
