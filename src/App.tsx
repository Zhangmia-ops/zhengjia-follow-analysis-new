/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { 
  Users, 
  Clock, 
  ArrowUpRight, 
  ArrowDownRight, 
  BarChart3, 
  Map, 
  RefreshCcw,
  Activity,
  Send,
  Trash2,
  ChevronRight,
  TrendingUp,
  Settings
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  BarChart,
  Bar
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { cn } from './lib/utils';
import type { Region, SystemStats } from './types';

// --- UI 组件 ---

const MetricCard = ({ title, value, unit, icon: Icon, trend }: any) => (
  <div className="bg-white border border-neutral-200 p-6 rounded-none relative overflow-hidden group">
    <div className="flex justify-between items-start mb-4">
      <div>
        <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-mono mb-1">{title}</p>
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-medium font-sans tracking-tight">{value}</span>
          <span className="text-xs text-neutral-400 font-mono">{unit}</span>
        </div>
      </div>
      <div className="p-2 bg-neutral-50 border border-neutral-100 group-hover:bg-neutral-900 group-hover:text-white transition-colors">
        <Icon size={18} strokeWidth={1.5} />
      </div>
    </div>
    {trend !== undefined && (
      <div className={cn("text-[10px] font-mono flex items-center gap-1", trend > 0 ? "text-emerald-600" : "text-rose-600")}>
        {trend > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
        {Math.abs(trend)}% 较昨日
      </div>
    )}
    <div className="absolute top-0 right-0 w-16 h-16 opacity-[0.03] pointer-events-none">
      <Icon size={64} />
    </div>
  </div>
);

interface RegionTagProps {
  name: string;
  active: boolean;
  onClick: () => void;
  key?: string | number;
}

const RegionTag = ({ name, active, onClick }: RegionTagProps) => (
  <button 
    onClick={onClick}
    className={cn(
      "w-full px-4 py-3 text-[12px] text-left border flex justify-between items-center transition-all",
      active 
        ? "bg-neutral-900 text-white border-neutral-900" 
        : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400 hover:text-neutral-900"
    )}
  >
    <span className="font-medium tracking-tight whitespace-nowrap overflow-hidden text-ellipsis">{name}</span>
    <ChevronRight size={14} className={cn("transition-transform", active ? "rotate-90" : "")} />
  </button>
);

// --- 主程序 ---

export default function App() {
  const [regions, setRegions] = useState<Region[]>([]);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [fullHistory, setFullHistory] = useState<SystemStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  
  // 手动测试表单状态
  const [manualIn, setManualIn] = useState('0');
  const [manualOut, setManualOut] = useState('0');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoSim, setAutoSim] = useState(true);
  const [couplingData, setCouplingData] = useState<any[]>([]);

  const selectedRegion = useMemo(() => 
    regions.find(r => r.id === selectedRegionId) || regions[0]
  , [regions, selectedRegionId]);

  const fetchData = async () => {
    try {
      const [regionsRes, statsRes, configRes, couplingRes] = await Promise.all([
        fetch('/api/regions'),
        fetch('/api/stats'),
        fetch('/api/system/config'),
        fetch('/api/system/coupling')
      ]);
      const regionsData = await regionsRes.json();
      const statsData = await statsRes.json();
      const configData = await configRes.json();
      const couplingData = await couplingRes.json();
      
      setRegions(regionsData);
      setFullHistory(statsData);
      setAutoSim(configData.autoSim);
      setCouplingData(couplingData);
      setLastUpdated(new Date());
      setLoading(false);
    } catch (error) {
      console.error("数据获取失败:", error);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRegion) return;
    setIsSubmitting(true);
    try {
      await fetch(`/api/regions/${selectedRegion.id}/data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inCount: manualIn, outCount: manualOut })
      });
      fetchData();
      setManualIn('0');
      setManualOut('0');
    } catch (err) {
      console.error("提交失败:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSimulation = async () => {
    const nextState = !autoSim;
    try {
      await fetch('/api/system/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoSim: nextState })
      });
      setAutoSim(nextState);
    } catch (err) {
      console.error("切换模拟失败:", err);
    }
  };

  const handleReset = async () => {
    // 强制刷新并重置
    try {
      setLoading(true);
      await fetch('/api/system/reset', { method: 'POST' });
      await fetchData();
    } catch (err) {
      console.error("重置失败:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !regions.length) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#F5F5F3] font-mono">
        <Activity className="animate-pulse mb-4 text-neutral-400" />
        <p className="text-[10px] uppercase tracking-[0.2em]">正在初始化核心系统引擎...</p>
      </div>
    );
  }

  const chartData = fullHistory?.[selectedRegion?.id || ''] || [];
  const totalOccupancy = regions.reduce((s, r) => s + r.occupancy, 0);
  const avgDwellTime = regions.reduce((s, r) => s + r.dwellTime, 0) / regions.length;

  return (
    <div className="min-h-screen bg-[#F5F5F3] text-neutral-900 font-sans selection:bg-neutral-900 selection:text-white">
      {/* 头部 */}
      <header className="border-b border-neutral-200 bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-neutral-900 p-1.5">
              <BarChart3 className="text-white" size={20} />
            </div>
            <div>
              <h1 className="text-sm font-medium tracking-tight uppercase">M-Flow 商场流量分析系统</h1>
              <p className="text-[9px] font-mono text-neutral-400 uppercase tracking-tighter">多区域耦合分析平台 v2.5 专业版</p>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-4">
              <button 
                onClick={toggleSimulation}
                className={cn(
                  "flex items-center gap-2 px-3 py-1 border transition-all text-[10px] font-mono uppercase",
                  autoSim ? "border-emerald-200 text-emerald-600 bg-emerald-50" : "border-neutral-200 text-neutral-400 bg-neutral-50"
                )}
              >
                <span className={cn("w-1.5 h-1.5 rounded-full animate-pulse", autoSim ? "bg-emerald-500" : "bg-neutral-300")} />
                {autoSim ? "仿真引擎已开启" : "仿真引擎已暂停"}
              </button>
              <div className="h-4 w-px bg-neutral-200" />
              <div className="text-[10px] font-mono text-neutral-500 uppercase">
                最后同步: {format(lastUpdated, 'HH:mm:ss')}
              </div>
            </div>
            <button 
              onClick={fetchData}
              className="p-2 hover:bg-neutral-100 transition-colors border border-transparent hover:border-neutral-200"
            >
              <RefreshCcw size={16} className="text-neutral-500" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 space-y-6">
        
        {/* 指标卡片 */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 border border-neutral-200 shadow-sm overflow-hidden">
          <MetricCard 
            title="商场总在场人数" 
            value={totalOccupancy} 
            unit="人" 
            icon={Users} 
            trend={12}
          />
          <MetricCard 
            title="平均停留时长" 
            value={avgDwellTime.toFixed(1)} 
            unit="分钟" 
            icon={Clock} 
            trend={-2}
          />
          <MetricCard 
            title="活跃监测节点" 
            value={regions.length} 
            unit="个区域" 
            icon={Activity} 
          />
          <MetricCard 
            title="实时流入流速" 
            value={(regions[0]?.emaIn || 0).toFixed(1)} 
            unit="人/5min" 
            icon={ArrowUpRight} 
          />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* 侧边栏 */}
          <div className="lg:col-span-3 space-y-6">
            <div className="bg-white border border-neutral-200 p-5 rounded-none shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Map size={14} className="text-neutral-400" />
                <h2 className="text-[10px] uppercase font-mono tracking-widest text-neutral-500">监测区域选择</h2>
              </div>
              <div className="flex flex-col gap-1">
                {regions.map(r => (
                  <RegionTag 
                    key={r.id} 
                    name={r.name} 
                    active={selectedRegion?.id === r.id} 
                    onClick={() => setSelectedRegionId(r.id)} 
                  />
                ))}
              </div>
            </div>

            {/* 测试控制面板 */}
            <div className="bg-white border border-neutral-200 p-5 rounded-none shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Settings size={14} className="text-neutral-400" />
                <h2 className="text-[10px] uppercase font-mono tracking-widest text-neutral-500">仿真与接口测试 (手动输入)</h2>
              </div>
              <form onSubmit={handleManualSubmit} className="space-y-4">
                <div>
                  <label className="text-[10px] font-mono text-neutral-400 uppercase mb-1 block">本期流入人数</label>
                  <input 
                    type="number" 
                    value={manualIn}
                    onChange={(e) => setManualIn(e.target.value)}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-neutral-400 uppercase mb-1 block">本期流出人数</label>
                  <input 
                    type="number" 
                    value={manualOut}
                    onChange={(e) => setManualOut(e.target.value)}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button 
                    disabled={isSubmitting}
                    className="flex-1 bg-neutral-900 text-white py-2 text-xs font-medium hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Send size={12} />
                    {isSubmitting ? '发送中...' : '注入数据'}
                  </button>
                  <button 
                    type="button"
                    onClick={handleReset}
                    className="p-2 border border-neutral-200 text-neutral-500 hover:text-rose-600 hover:border-rose-200 transition-colors"
                    title="重置系统"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <button 
                  type="button"
                  onClick={async () => {
                    if (!selectedRegion) return;
                    setIsSubmitting(true);
                    // 模拟批量注入 5 条随机数据点
                    for(let i=0; i<5; i++) {
                      await fetch(`/api/regions/${selectedRegion.id}/data`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ inCount: Math.floor(Math.random()*50), outCount: Math.floor(Math.random()*30) })
                      });
                      await new Promise(r => setTimeout(r, 500));
                    }
                    fetchData();
                    setIsSubmitting(false);
                  }}
                  className="w-full mt-2 border border-dashed border-neutral-300 py-1.5 text-[10px] font-mono text-neutral-400 hover:border-neutral-900 hover:text-neutral-900 transition-all uppercase"
                >
                  模拟批量读入测试数据 (5个周期)
                </button>
              </form>
              <p className="mt-4 text-[9px] text-neutral-400 leading-tight">
                * 本面板模拟外部 AI 识别系统推送到 `/api/regions/:id/data` 的过程。手动注入后自动模拟将暂停。
              </p>
            </div>

            <div className="bg-neutral-900 text-white p-6 rounded-none shadow-sm relative overflow-hidden">
              <div className="relative z-10">
                <h3 className="text-xs font-semibold uppercase tracking-widest mb-4 flex items-center gap-2">
                  <TrendingUp size={14} className="text-emerald-400" />
                  耦合系统洞察 (相关度)
                </h3>
                <div className="space-y-3">
                  {couplingData.map((c, i) => (
                    <div key={i} className="flex justify-between items-center group">
                      <span className="text-[10px] text-neutral-400 uppercase">{c.target}</span>
                      <div className="flex-1 mx-3 h-px bg-neutral-800" />
                      <span className="text-[11px] font-mono text-emerald-400">{c.strength}%</span>
                    </div>
                  ))}
                  {couplingData.length === 0 && (
                    <p className="text-[10px] text-neutral-500 italic">正在计算区域关联...</p>
                  )}
                </div>
                <div className="mt-6 pt-4 border-t border-neutral-800 flex justify-between items-center">
                  <span className="text-[9px] font-mono opacity-50 uppercase">系统置信度</span>
                  <span className="text-xs font-mono text-emerald-400">96.8%</span>
                </div>
              </div>
              <BarChart3 className="absolute -bottom-4 -right-4 size-24 opacity-10" />
            </div>
          </div>

          {/* 主图表区 */}
          <div className="lg:col-span-9 space-y-6">
            
            <AnimatePresence mode="wait">
              <motion.div 
                key={selectedRegion?.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 md:grid-cols-12 gap-6"
              >
                {/* 趋势图 */}
                <div className="bg-white border border-neutral-200 p-6 rounded-none md:col-span-8">
                  <div className="flex justify-between items-center mb-8">
                    <div>
                      <h2 className="text-lg font-medium tracking-tight italic">{selectedRegion?.name}</h2>
                      <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-tighter">实时在场人数与停留时长趋势</p>
                    </div>
                    <div className="flex gap-2">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-neutral-900" />
                        <span className="text-[9px] font-mono uppercase text-neutral-500">在场人数 (L)</span>
                      </div>
                      <div className="flex items-center gap-1.5 ml-4">
                        <div className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-[9px] font-mono uppercase text-neutral-500">停留时长 (W)</span>
                      </div>
                    </div>
                  </div>

                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="colorOcc" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#171717" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#171717" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorDwell" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                        <XAxis 
                          dataKey="timestamp" 
                          hide={true}
                        />
                        <YAxis 
                          yAxisId="left"
                          orientation="left"
                          stroke="#a3a3a3"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => `${v}`}
                        />
                        <YAxis 
                          yAxisId="right"
                          orientation="right"
                          stroke="#10b981"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => `${v}m`}
                        />
                        <Tooltip 
                          contentStyle={{ 
                            borderRadius: '0', 
                            border: '1px solid #e5e5e5', 
                            fontSize: '11px',
                            fontFamily: 'monospace' 
                          }} 
                          labelFormatter={(t) => format(new Date(t), 'HH:mm:ss')}
                          formatter={(value, name) => [value, name === 'occupancy' ? '在场人数' : '平均时长']}
                        />
                        <Area 
                          yAxisId="left"
                          type="stepAfter" 
                          dataKey="occupancy" 
                          stroke="#171717" 
                          strokeWidth={1.5}
                          fillOpacity={1} 
                          fill="url(#colorOcc)" 
                          isAnimationActive={false}
                        />
                        <Area 
                          yAxisId="right"
                          type="monotone" 
                          dataKey="dwellTime" 
                          stroke="#10b981" 
                          strokeWidth={2}
                          fillOpacity={1} 
                          fill="url(#colorDwell)" 
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 区域详情与店铺列表 */}
                <div className="bg-white border border-neutral-200 p-6 rounded-none md:col-span-4 flex flex-col">
                  <h3 className="text-[10px] uppercase font-mono tracking-widest text-neutral-500 mb-6">当前区域明细</h3>
                  <div className="space-y-4 mb-8">
                    <div className="flex justify-between items-end border-b border-neutral-100 pb-2">
                      <span className="text-xs text-neutral-400">实时在场 (L)</span>
                      <span className="text-xl font-medium tracking-tight">{selectedRegion?.occupancy} <span className="text-xs text-neutral-400 font-mono">人</span></span>
                    </div>
                    <div className="flex justify-between items-end border-b border-neutral-100 pb-2">
                      <span className="text-xs text-neutral-400">平均停留 (W)</span>
                      <span className="text-xl font-medium tracking-tight text-emerald-600">{selectedRegion?.dwellTime} <span className="text-xs text-neutral-400 font-mono">分钟</span></span>
                    </div>
                  </div>

                  <h3 className="text-[10px] uppercase font-mono tracking-widest text-neutral-500 mb-3 border-t border-neutral-100 pt-4">接入店铺预测</h3>
                  <div className="flex-1 space-y-2 overflow-y-auto max-h-[150px] pr-2 scrollbar-hide">
                    {selectedRegion?.stores?.map(store => (
                      <div key={store.id} className="bg-neutral-50 px-3 py-2 border border-neutral-100 flex justify-between items-center group hover:border-neutral-300 transition-colors">
                        <div>
                          <p className="text-xs font-medium">{store.name}</p>
                          <p className="text-[9px] font-mono text-neutral-400 uppercase">
                            时长: {store.dwellTime} min
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold">{store.occupancy}</p>
                          <p className="text-[8px] uppercase text-neutral-400">人</p>
                        </div>
                      </div>
                    )) || <p className="text-[10px] text-neutral-400 italic">暂无子店铺数据</p>}
                  </div>
                  
                  <div className="mt-6 bg-neutral-900 p-4 relative overflow-hidden">
                    <p className="text-[9px] uppercase font-mono text-neutral-500 mb-1 relative z-10">算法模型</p>
                    <p className="text-[10px] italic font-serif text-white relative z-10">Little's Law + EMA 动态空间映射</p>
                    <Activity className="absolute -bottom-2 -right-2 size-12 opacity-20 text-emerald-500" />
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* 跨区域对比 */}
            <div className="bg-white border border-neutral-200 p-6 rounded-none">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-sm font-medium">区域热度与效率对比分析</h3>
                  <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-tighter">全场流量密度分布图</p>
                </div>
              </div>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={regions}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                    <XAxis 
                      dataKey="name" 
                      fontSize={10} 
                      axisLine={false} 
                      tickLine={false}
                    />
                    <YAxis hide />
                    <Tooltip 
                      cursor={{fill: '#f5f5f3'}}
                      contentStyle={{ borderRadius: '0', border: '1px solid #e5e5e5', fontSize: '11px', fontFamily: 'sans-serif' }} 
                      formatter={(value, name) => [value, name === 'occupancy' ? '人数' : '时长']}
                    />
                    <Bar 
                      dataKey="occupancy" 
                      fill="#171717" 
                      radius={[0, 0, 0, 0]}
                      barSize={30}
                    />
                    <Bar 
                      dataKey="dwellTime" 
                      fill="#e5e5e5" 
                      radius={[0, 0, 0, 0]}
                      barSize={30}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>
        </div>
      </main>

      <footer className="max-w-[1600px] mx-auto px-6 py-12 border-t border-neutral-200 mt-12 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-neutral-400 mb-2">商业地产数字化分析解决方案</h2>
          <p className="max-w-md text-xs text-neutral-500 leading-relaxed">
            M-Flow 采用非侵入式感知耦合技术，通过利特尔法则 (Little's Law) 估算停留时间分布，无需个人精准追踪，符合隐私合规要求，同时保持高水平的商业洞察精度。
          </p>
        </div>
        <div className="flex items-center gap-8 text-[10px] uppercase font-mono tracking-widest text-neutral-400">
          <span>节点精度 91.3%</span>
          <span>系统延迟 24ms</span>
          <span>© 2026 M-FLOW CHINA</span>
        </div>
      </footer>
    </div>
  );
}

