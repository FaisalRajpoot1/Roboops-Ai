import { Router } from 'express'
import { getDashboard, getCharts, getPredictions, getLeaderboard, queryAnalytics, getExportData, getShiftReport, getInsights, runWhatIf, getAnomalies, getSLAMetrics, getTimelineComparison, getEnergyMetrics, getIncidentReports, generateIncidentReport } from '../controllers/analytics.controller'

const router = Router()

// GET /api/analytics/dashboard - Retrieve KPI dashboard data
router.get('/dashboard', getDashboard)

// GET /api/analytics/charts - Retrieve chart data (supports ?timeRange=today|week|month)
router.get('/charts', getCharts)

// GET /api/analytics/predictions - Generate predictive analytics
router.get('/predictions', getPredictions)

// GET /api/analytics/leaderboard - Fleet efficiency leaderboard
router.get('/leaderboard', getLeaderboard)

// POST /api/analytics/query - Natural language analytics query (Gemini AI)
router.post('/query', queryAnalytics)

// GET /api/analytics/export - Retrieve data for export (?type=tasks|alerts|logs|analytics)
router.get('/export', getExportData)

// GET /api/analytics/shift-report - Generate shift handoff report
router.get('/shift-report', getShiftReport)

// GET /api/analytics/insights - AI-powered fleet insights
router.get('/insights', getInsights)

// POST /api/analytics/what-if - What-if scenario simulation
router.post('/what-if', runWhatIf)

// GET /api/analytics/anomalies - AI-detected anomalies
router.get('/anomalies', getAnomalies)

// GET /api/analytics/sla - SLA compliance metrics
router.get('/sla', getSLAMetrics)

// GET /api/analytics/timeline-comparison - Compare fleet performance across two periods
router.get('/timeline-comparison', getTimelineComparison)

// GET /api/analytics/energy - Fleet energy metrics
router.get('/energy', getEnergyMetrics)

// GET /api/analytics/incidents - Retrieve incident reports
router.get('/incidents', getIncidentReports)

// POST /api/analytics/incidents/generate - Manually trigger incident report generation
router.post('/incidents/generate', generateIncidentReport)

export default router
