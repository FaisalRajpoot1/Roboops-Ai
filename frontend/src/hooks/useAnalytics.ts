import { useEffect, useState, useCallback } from 'react'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { updateKPIs, setChartData } from '@/store/slices/analyticsSlice'
import api from '@/services/api'

export function useAnalytics(timeRange: string = 'today') {
  const dispatch = useAppDispatch()
  const { kpis, chartData } = useAppSelector((state) => state.analytics)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAnalytics = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashboardRes, performanceRes] = await Promise.allSettled([
        api.get('/analytics/dashboard'),
        api.get('/analytics/charts', { params: { timeRange } }),
      ])

      if (dashboardRes.status === 'fulfilled') {
        const dashData = dashboardRes.value.data?.data ?? dashboardRes.value.data
        if (dashData) {
          dispatch(updateKPIs(dashData))
        }
      } else {
        console.error('Failed to fetch dashboard analytics:', dashboardRes.reason)
      }

      if (performanceRes.status === 'fulfilled') {
        const perfData = performanceRes.value.data?.data ?? performanceRes.value.data
        if (perfData) {
          dispatch(setChartData(perfData))
        }
      } else {
        console.error('Failed to fetch performance data:', performanceRes.reason)
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err)
      setError('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [dispatch, timeRange])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  return { kpis, chartData, loading, error, refetch: fetchAnalytics }
}
