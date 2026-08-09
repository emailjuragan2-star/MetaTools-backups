import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// GET - Get activity logs for an automation
export async function GET(request: NextRequest) {
  try {
    const automationId = request.nextUrl.searchParams.get('automationId');
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50');
    
    if (!automationId) {
      return NextResponse.json({ error: 'Automation ID required' }, { status: 400 });
    }

    const { data: logs, error } = await supabaseAdmin
      .from('budget_automation_logs')
      .select('*')
      .eq('automation_id', automationId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching logs:', error);
      return NextResponse.json({ error: 'Failed to fetch logs' }, { status: 500 });
    }

    return NextResponse.json({ logs: logs || [] }, { status: 200 });
  } catch (error) {
    console.error('Get logs error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
