import { NextResponse } from 'next/server';
import {
  getAIPromptSettings,
  updateAIPromptSettings,
  AIPromptSettingsData,
} from '@/lib/aiPromptSettings';
import { recordServerAudit } from '@/lib/serverAuditLogger';

export async function GET() {
  try {
    const data = await getAIPromptSettings();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('Error fetching AI prompt settings:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch AI prompts' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body: AIPromptSettingsData = await req.json();
    if (!body || !body.prompts || !body.config) {
      return NextResponse.json({ error: 'Invalid prompt settings data payload' }, { status: 400 });
    }

    await updateAIPromptSettings(body);
    await recordServerAudit({
      req,
      source: 'Admin Panel',
      module: 'AI Prompts',
      category: 'ai_agent',
      action: 'AI_PROMPTS_UPDATED',
      entity: 'AI System Prompts & Directives',
      entityId: 'ai_prompt_settings',
      newValue: `${Object.keys(body.prompts || {}).length} prompt templates`,
      details: 'Updated AI system prompts, tone directives, and generation configuration.',
    });
    return NextResponse.json({
      success: true,
      message: 'AI Prompts and directives saved successfully',
    });
  } catch (error: any) {
    console.error('Error updating AI prompt settings:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to save AI prompts' },
      { status: 500 }
    );
  }
}
