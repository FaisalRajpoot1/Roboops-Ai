import { useState, useMemo } from 'react'
import { DollarSign, Download, TrendingUp } from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { useAppSelector } from '@/store/hooks'

// ── Constants ─────────────────────────────────────────────────────────────

const PIE_COLORS = ['#f59e0b', '#6366f1', '#ef4444']

// ── Component ─────────────────────────────────────────────────────────────

export default function CostCalculator() {
  const robots = useAppSelector((state) => state.robots.robots)
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const kpis = useAppSelector((state) => state.analytics.kpis)

  // Configuration inputs
  const [robotHourlyRate, setRobotHourlyRate] = useState(15)
  const [electricityCost, setElectricityCost] = useState(0.12)
  const [maintenanceCost, setMaintenanceCost] = useState(50)
  const [humanHourlyRate, setHumanHourlyRate] = useState(35)

  const calculations = useMemo(() => {
    const robotCount = Math.max(robots.length, 1)
    const tasksCompleted = kpis.deliveriesToday || tasks.filter((t) => t.status === 'completed').length || 1
    const avgTaskTimeMinutes = kpis.avgDeliveryTime || 4
    const avgTaskTimeHours = avgTaskTimeMinutes / 60

    // Power consumption: ~0.5 kWh per active hour per robot
    const kwhPerRobotHour = 0.5
    const activeHoursPerDay = 16 // Assume 16 active hours per day

    // Electricity cost per robot per hour
    const electricityPerRobotHour = kwhPerRobotHour * electricityCost

    // Maintenance: assume service every 500 hours
    const serviceIntervalHours = 500
    const maintenancePerHour = maintenanceCost / serviceIntervalHours

    // Cost per robot per hour
    const costPerRobotPerHour = electricityPerRobotHour + maintenancePerHour

    // Cost per task
    const costPerTask = costPerRobotPerHour * avgTaskTimeHours

    // Daily fleet cost
    const dailyFleetCost = costPerRobotPerHour * robotCount * activeHoursPerDay

    // Monthly projection
    const monthlyProjection = dailyFleetCost * 30

    // Human equivalent cost (1 human handles ~4 tasks/hour, robots handle more)
    const robotTasksPerHour = avgTaskTimeHours > 0 ? 1 / avgTaskTimeHours : 8
    const totalTasksPerDay = tasksCompleted > 0 ? tasksCompleted : robotTasksPerHour * activeHoursPerDay * robotCount
    const humansNeeded = Math.ceil(totalTasksPerDay / (4 * activeHoursPerDay)) // 4 tasks/hr per human
    const humanDailyCost = humansNeeded * humanHourlyRate * activeHoursPerDay
    const humanMonthlyCost = humanDailyCost * 30

    // ROI
    const monthlySavings = humanMonthlyCost - monthlyProjection
    const savingsPercent = humanMonthlyCost > 0 ? (monthlySavings / humanMonthlyCost) * 100 : 0

    // Breakdown for pie chart
    const electricityTotal = electricityPerRobotHour * robotCount * activeHoursPerDay * 30
    const maintenanceTotal = maintenancePerHour * robotCount * activeHoursPerDay * 30
    const downtimeEstimate = monthlyProjection * 0.05 // 5% downtime cost

    return {
      costPerRobotPerHour: costPerRobotPerHour,
      costPerTask: costPerTask,
      dailyFleetCost: dailyFleetCost,
      monthlyProjection: monthlyProjection,
      humanMonthlyCost: humanMonthlyCost,
      monthlySavings: monthlySavings,
      savingsPercent: savingsPercent,
      humansNeeded: humansNeeded,
      robotCount: robotCount,
      breakdown: [
        { name: 'Electricity', value: Math.round(electricityTotal * 100) / 100 },
        { name: 'Maintenance', value: Math.round(maintenanceTotal * 100) / 100 },
        { name: 'Downtime', value: Math.round(downtimeEstimate * 100) / 100 },
      ],
      comparisonData: [
        { name: 'Daily', Robot: Math.round(dailyFleetCost * 100) / 100, Human: Math.round(humanDailyCost * 100) / 100 },
        { name: 'Monthly', Robot: Math.round(monthlyProjection * 100) / 100, Human: Math.round(humanMonthlyCost * 100) / 100 },
      ],
    }
  }, [robots.length, tasks, kpis, robotHourlyRate, electricityCost, maintenanceCost, humanHourlyRate])

  const exportSummary = () => {
    const lines = [
      'RoboOps Operational Cost Summary',
      '================================',
      `Date: ${new Date().toLocaleDateString()}`,
      '',
      'Configuration:',
      `  Robot Hourly Rate: $${robotHourlyRate}/hr`,
      `  Electricity Cost: $${electricityCost}/kWh`,
      `  Maintenance Cost: $${maintenanceCost}/service`,
      `  Human Equivalent Rate: $${humanHourlyRate}/hr`,
      '',
      'Results:',
      `  Fleet Size: ${calculations.robotCount} robots`,
      `  Cost per Robot/Hour: $${calculations.costPerRobotPerHour.toFixed(2)}`,
      `  Cost per Task: $${calculations.costPerTask.toFixed(2)}`,
      `  Daily Fleet Cost: $${calculations.dailyFleetCost.toFixed(2)}`,
      `  Monthly Projection: $${calculations.monthlyProjection.toFixed(2)}`,
      '',
      'vs Human Staff:',
      `  Humans Needed: ${calculations.humansNeeded}`,
      `  Human Monthly Cost: $${calculations.humanMonthlyCost.toFixed(2)}`,
      `  Monthly Savings: $${calculations.monthlySavings.toFixed(2)}`,
      `  Savings: ${calculations.savingsPercent.toFixed(1)}%`,
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'roboops-cost-summary.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  const fmt = (value: number): string => {
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}k`
    return `$${value.toFixed(2)}`
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <DollarSign className="h-4.5 w-4.5 text-amber-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Operational Cost Calculator</h3>
            <p className="text-xs text-muted-foreground">Estimate costs per robot, per task, with ROI analysis</p>
          </div>
        </div>
        <button
          onClick={exportSummary}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-secondary/50 text-muted-foreground border border-border rounded-lg hover:bg-secondary transition-all"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Configuration */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Configuration</h4>

          {/* Robot Hourly Rate */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-foreground">Robot Hourly Rate</label>
              <span className="text-xs font-mono text-amber-400 font-bold">${robotHourlyRate}/hr</span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={1}
              value={robotHourlyRate}
              onChange={(e) => setRobotHourlyRate(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
              <span>$5</span>
              <span>$50</span>
            </div>
          </div>

          {/* Electricity Cost */}
          <div>
            <label className="text-xs font-medium text-foreground mb-1.5 block">Electricity Cost per kWh</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
              <input
                type="number"
                min={0.01}
                max={1}
                step={0.01}
                value={electricityCost}
                onChange={(e) => setElectricityCost(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-secondary/30 pl-6 pr-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {/* Maintenance Cost */}
          <div>
            <label className="text-xs font-medium text-foreground mb-1.5 block">Maintenance Cost per Service</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
              <input
                type="number"
                min={10}
                max={500}
                step={5}
                value={maintenanceCost}
                onChange={(e) => setMaintenanceCost(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-secondary/30 pl-6 pr-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {/* Human Rate */}
          <div>
            <label className="text-xs font-medium text-foreground mb-1.5 block">Human Equivalent Hourly Rate</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
              <input
                type="number"
                min={10}
                max={100}
                step={1}
                value={humanHourlyRate}
                onChange={(e) => setHumanHourlyRate(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-secondary/30 pl-6 pr-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Cost Summary</h4>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Cost/Robot/Hour</p>
              <p className="text-lg font-bold text-amber-400 mt-1">{fmt(calculations.costPerRobotPerHour)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Cost/Task</p>
              <p className="text-lg font-bold text-amber-400 mt-1">{fmt(calculations.costPerTask)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Daily Fleet Cost</p>
              <p className="text-lg font-bold text-foreground mt-1">{fmt(calculations.dailyFleetCost)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Monthly Projection</p>
              <p className="text-lg font-bold text-foreground mt-1">{fmt(calculations.monthlyProjection)}</p>
            </div>
          </div>

          {/* ROI Section */}
          <div className={`rounded-lg border p-3 ${calculations.monthlySavings > 0 ? 'border-green-500/20 bg-green-500/5' : 'border-red-500/20 bg-red-500/5'}`}>
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className={`h-4 w-4 ${calculations.monthlySavings > 0 ? 'text-green-400' : 'text-red-400'}`} />
              <span className="text-xs font-semibold text-foreground">ROI vs Human Staff</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-2">
              <div className="text-center">
                <p className="text-[10px] text-muted-foreground">Human Cost/mo</p>
                <p className="text-sm font-bold text-foreground">{fmt(calculations.humanMonthlyCost)}</p>
                <p className="text-[10px] text-muted-foreground">{calculations.humansNeeded} staff</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-muted-foreground">Robot Cost/mo</p>
                <p className="text-sm font-bold text-foreground">{fmt(calculations.monthlyProjection)}</p>
                <p className="text-[10px] text-muted-foreground">{calculations.robotCount} robots</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-muted-foreground">Savings/mo</p>
                <p className={`text-sm font-bold ${calculations.monthlySavings > 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {fmt(Math.abs(calculations.monthlySavings))}
                </p>
                <p className={`text-[10px] font-semibold ${calculations.savingsPercent > 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {calculations.savingsPercent > 0 ? '+' : ''}{calculations.savingsPercent.toFixed(1)}%
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-5">
        {/* Pie Chart */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Cost Breakdown (Monthly)</h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={calculations.breakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={70}
                  dataKey="value"
                  label={({ name, value }) => `${name}: $${value}`}
                >
                  {calculations.breakdown.map((_entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [`$${value.toFixed(2)}`, 'Cost']}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Comparison Bar Chart */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Robot vs Human Staff</h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={calculations.comparisonData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <Tooltip
                  formatter={(value: number) => [`$${value.toFixed(2)}`, '']}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Robot" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Human" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
