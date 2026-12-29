"use client";
import { useState } from "react";
type Child = { id: string; name: string; canViewAcademic: boolean; className: string | null };
export function ChildrenSelector({ items }: { items: Child[] }) {
  const [id, setId] = useState(items[0]?.id ?? "");
  const child = items.find((item) => item.id === id);
  if (!child) return <p className="text-sm leading-6 text-slate-500">No children are currently linked with portal access. Please contact your school administrator.</p>;
  return <div>{items.length > 1 && <div className="mb-5"><label htmlFor="child" className="mb-2 block text-sm font-medium text-slate-700">Select a child</label><select id="child" value={id} onChange={(e)=>setId(e.target.value)} className="h-11 w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-2 focus:outline-indigo-600">{items.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}<p className="text-lg font-semibold text-slate-900">{child.name}</p><p className="mt-2 text-sm text-slate-500">{child.canViewAcademic ? child.className ?? "No current enrollment" : "Academic information is not available for this relationship."}</p></div>;
}
