import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// GET - Get notifications for user
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    // Get alerts as notifications
    const { data: alerts, error: alertError } = await supabase
      .from('alerts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (alertError) {
      console.error('Error fetching alerts:', alertError);
      return NextResponse.json({ notifications: [] }, { status: 200 });
    }

    // Transform alerts to notifications format
    const notifications = (alerts || []).map(alert => ({
      id: alert.id,
      type: alert.severity === 'error' ? 'error' : 
            alert.severity === 'warning' ? 'warning' : 
            alert.severity === 'success' ? 'success' : 'info',
      title: alert.message,
      message: alert.message,
      account_name: alert.ad_account_id || null,
      created_at: alert.created_at,
    }));

    return NextResponse.json({ notifications }, { status: 200 });

  } catch (error) {
    console.error('Notifications error:', error);
    return NextResponse.json({ notifications: [] }, { status: 200 });
  }
}
