import React, { useState } from 'react';
import { Database, FileText, CheckCircle2, Copy, Check } from 'lucide-react';

export const DbmsDocumentationView: React.FC = () => {
  const [copiedQuery, setCopiedQuery] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedQuery(id);
    setTimeout(() => setCopiedQuery(null), 1500);
  };

  const sampleQueries = [
    {
      id: 'q1',
      title: '1. Overall Campus Recovery Rate & Volume Metrics',
      sql: `SELECT
  (SELECT COUNT(*) FROM lost_reports) AS total_lost_reports,
  (SELECT COUNT(*) FROM found_items) AS total_found_items,
  (SELECT COUNT(*) FROM handover_records) AS successfully_recovered,
  ROUND((SELECT COUNT(*) FROM handover_records) * 100.0 / NULLIF((SELECT COUNT(*) FROM found_items), 0), 2) AS recovery_rate_percentage;`,
    },
    {
      id: 'q2',
      title: '2. Most Frequently Reported Categories (GROUP BY & ORDER BY)',
      sql: `SELECT
  c.category_id,
  c.category_name,
  COUNT(lr.lost_report_id) AS total_lost_count
FROM categories c
LEFT JOIN lost_reports lr ON c.category_id = lr.category_id
GROUP BY c.category_id, c.category_name
ORDER BY total_lost_count DESC;`,
    },
    {
      id: 'q3',
      title: '3. Campus Location Hotspots for Loss & Recovery (Multi-Table JOIN)',
      sql: `SELECT
  loc.building_name,
  COUNT(DISTINCT lr.lost_report_id) AS lost_incidents,
  COUNT(DISTINCT fi.found_item_id) AS found_incidents,
  (COUNT(DISTINCT lr.lost_report_id) + COUNT(DISTINCT fi.found_item_id)) AS total_activity
FROM campus_locations loc
LEFT JOIN lost_reports lr ON loc.location_id = lr.location_id
LEFT JOIN found_items fi ON loc.location_id = fi.found_location_id
GROUP BY loc.location_id, loc.building_name
ORDER BY total_activity DESC;`,
    },
    {
      id: 'q4',
      title: '4. Found Items with Zero Ownership Claims (LEFT JOIN & IS NULL)',
      sql: `SELECT
  fi.found_item_id,
  fi.item_title,
  c.category_name,
  loc.building_name,
  fi.found_datetime,
  fi.status
FROM found_items fi
INNER JOIN categories c ON fi.category_id = c.category_id
INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
LEFT JOIN claims cl ON fi.found_item_id = cl.found_item_id
WHERE cl.claim_id IS NULL AND fi.status = 'AVAILABLE';`,
    },
    {
      id: 'q5',
      title: '5. Complete Physical Chain of Custody History for an Item',
      sql: `SELECT
  cr.custody_id,
  cr.found_item_id,
  fi.item_title,
  cr.action,
  fu.full_name AS from_person,
  tu.full_name AS to_person,
  loc.building_name AS location_name,
  cr.notes,
  rec.full_name AS recorded_by_staff,
  cr.created_at AS timestamp
FROM custody_records cr
INNER JOIN found_items fi ON cr.found_item_id = fi.found_item_id
LEFT JOIN users fu ON cr.from_user_id = fu.user_id
LEFT JOIN users tu ON cr.to_user_id = tu.user_id
LEFT JOIN campus_locations loc ON cr.location_id = loc.location_id
INNER JOIN users rec ON cr.recorded_by = rec.user_id
WHERE cr.found_item_id = 2
ORDER BY cr.created_at ASC;`,
    },
    {
      id: 'q6',
      title: '6. Average Recovery Time from Discovery to Handover (Date/Time Functions)',
      sql: `SELECT
  COUNT(hr.handover_id) AS completed_handovers,
  ROUND(AVG(TIMESTAMPDIFF(HOUR, fi.found_datetime, hr.handover_datetime)), 1) AS avg_hours_to_handover,
  ROUND(AVG(TIMESTAMPDIFF(DAY, fi.found_datetime, hr.handover_datetime)), 1) AS avg_days_to_handover
FROM handover_records hr
INNER JOIN claims c ON hr.claim_id = c.claim_id
INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id;`,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto py-8 space-y-8">
      {/* Overview Banner */}
      <div className="p-8 bg-slate-900 text-white rounded-2xl shadow-lg border border-slate-800 space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase text-indigo-400 bg-indigo-950/60 border border-indigo-800/60 px-3 py-1 rounded-md">
          <Database className="w-3.5 h-3.5" />
          <span>Academic DBMS Evaluation Documentation</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
          FindIT Relational Schema, 3NF Normalization & Transactions
        </h1>
        <p className="text-slate-300 text-xs md:text-sm leading-relaxed max-w-3xl">
          Complete DBMS Mini-Project specification with 12 core normalized tables, strict referential integrity, foreign key constraints, application-level AES-256-GCM encryption, and atomic MySQL transactions.
        </p>
      </div>

      {/* 12 Core Tables Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileText className="w-4 h-4 text-indigo-600" />
          <span>12 Core Relational Tables & Storage Roles</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">1. users</div>
            <p className="text-slate-600 text-[11px]">Primary student, staff, and admin accounts with bcrypt hashes and roles.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">2. categories</div>
            <p className="text-slate-600 text-[11px]">Normalized lookup of campus property classifications (Electronics, ID Cards, etc.).</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">3. campus_locations</div>
            <p className="text-slate-600 text-[11px]">Standardized buildings, areas, floors, and collection desks.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">4. lost_reports</div>
            <p className="text-slate-600 text-[11px]">Loss reports with public descriptions and private verification details.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">5. found_items</div>
            <p className="text-slate-600 text-[11px]">Discovered property with current custody pointers (AVAILABLE, RESERVED, RETURNED).</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">6. report_images</div>
            <p className="text-slate-600 text-[11px]">Multi-photo relationship with CHECK constraint for lost or found assignment.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">7. match_suggestions</div>
            <p className="text-slate-600 text-[11px]">Resolves M:N relationship between lost reports and found items with scores.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">8. claims</div>
            <p className="text-slate-600 text-[11px]">Ownership claims submitted by students with UNIQUE(found_item_id, claimant_id).</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">9. verification_questions</div>
            <p className="text-slate-600 text-[11px]">Private security challenge questions; expected answers encrypted with AES-256-GCM.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">10. claim_responses</div>
            <p className="text-slate-600 text-[11px]">Claimant answers verified by administrators (PENDING, CORRECT, INCORRECT).</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">11. custody_records</div>
            <p className="text-slate-600 text-[11px]">Immutable historical chain of custody tracking physical transfers and deposits.</p>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="font-bold font-mono text-indigo-600">12. handover_records</div>
            <p className="text-slate-600 text-[11px]">Final verified handover receipts for approved claims (1:1 with approved claim).</p>
          </div>
        </div>
      </div>

      {/* 3NF Normalization Justification */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">3NF Normalization Defense & Justifications</h2>
        <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">1. First Normal Form (1NF) Compliance</strong>
            All attributes contain strictly atomic, scalar values. Repeating groups such as multiple images or multiple verification questions are separated into dedicated child tables (`report_images`, `verification_questions`, `claim_responses`) rather than concatenated strings.
          </div>
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">2. Second Normal Form (2NF) Compliance</strong>
            All tables use surrogate integer primary keys. Composite natural alternate keys (e.g. `(lost_report_id, found_item_id)` in `match_suggestions`) hold attributes (`match_score`, `match_reason`) that are fully functionally dependent on the entire composite pair, eliminating partial key dependencies.
          </div>
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <strong className="text-slate-900 block mb-1">3. Third Normal Form (3NF) Compliance</strong>
            Non-prime attributes depend only on the primary key, eliminating transitive dependencies. For example, `campus_locations` is stored separately so that building names and landmarks do not repeat in lost/found rows. Custody history is separated from the volatile current custody state to preserve historical auditability without redundancy.
          </div>
        </div>
      </div>

      {/* Sample SQL Queries for MySQL Workbench Demonstration */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Executable SQL Demonstration Queries</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Copy and run these queries in MySQL Workbench or against `findit_db` to evaluate aggregation, joins, subqueries, and views.
          </p>
        </div>

        <div className="space-y-4">
          {sampleQueries.map((q) => (
            <div key={q.id} className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">{q.title}</span>
                <button
                  onClick={() => copyToClipboard(q.sql, q.id)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors flex items-center gap-1"
                >
                  {copiedQuery === q.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedQuery === q.id ? 'Copied' : 'Copy SQL'}</span>
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono bg-slate-900 text-slate-200 overflow-x-auto leading-relaxed">
                {q.sql}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
