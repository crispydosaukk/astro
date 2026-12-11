'use client';
import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface ReportsChartsProps {
  discoveryData: Array<{ month: string; discovered: number; qualified: number; contacted: number }>;
  recruitmentData: Array<{ month: string; applications: number; approved: number; rejected: number }>;
  sourceData: Array<{ name: string; value: number; color: string }>;
  verificationData: Array<{ month: string; started: number; completed: number; verified: number; failed: number }>;
}

export default function ReportsCharts({
  discoveryData,
  recruitmentData,
  sourceData,
  verificationData,
}: ReportsChartsProps) {
  return (
    <>
      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4">Discovery Trend</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={discoveryData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe3" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="discovered" fill="#713B32" radius={[3, 3, 0, 0]} name="Discovered" />
              <Bar dataKey="qualified" fill="#B88A44" radius={[3, 3, 0, 0]} name="Qualified" />
              <Bar dataKey="contacted" fill="#D8B66A" radius={[3, 3, 0, 0]} name="Contacted" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4">Recruitment Pipeline</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={recruitmentData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe3" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="applications" stroke="#713B32" strokeWidth={2} dot={{ r: 3 }} name="Applications" />
              <Line type="monotone" dataKey="approved" stroke="#B88A44" strokeWidth={2} dot={{ r: 3 }} name="Approved" />
              <Line type="monotone" dataKey="rejected" stroke="#D8B66A" strokeWidth={2} dot={{ r: 3 }} name="Rejected" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4">Candidates by Source</h3>
          {sourceData.length === 0 ? (
            <div className="h-[180px] flex items-center justify-center text-xs text-muted-foreground">
              No candidate source data recorded yet.
            </div>
          ) : (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={sourceData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value">
                    {sourceData?.map((entry, index) => (
                      <Cell key={index} fill={entry?.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {sourceData?.map((s) => (
                  <div key={s?.name} className="flex items-center gap-2 text-sm">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: s?.color }} />
                    <span className="text-muted-foreground">{s?.name}</span>
                    <span className="font-semibold text-foreground ml-auto">{s?.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4">Verification Report</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={verificationData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe3" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="started" fill="#713B32" radius={[3, 3, 0, 0]} name="Started" />
              <Bar dataKey="verified" fill="#B88A44" radius={[3, 3, 0, 0]} name="Verified" />
              <Bar dataKey="failed" fill="#D8B66A" radius={[3, 3, 0, 0]} name="Failed" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}
