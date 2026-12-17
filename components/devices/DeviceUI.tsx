import type { DeviceModel, RegistrationStatus } from "@prisma/client";
import { Monitor } from "lucide-react";
import { WarrantyBadge } from "@/components/shared/Badges";
import { coverage } from "@/lib/domain/device-warranty";

export type Model = Pick<DeviceModel, "id" | "name" | "code" | "image" | "warrantyMonths" | "isActive">;
export type Option = { value: string; label: string };

export function ModelPhoto({ model }: { model?: Pick<Model, "name" | "image"> | null }) {
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-100 bg-sky-50 text-primary">
      {model?.image ? <img src={model.image} alt={model.name} width={64} height={64}
        className="h-full w-full object-contain bg-white" /> : <Monitor size={24} />}
    </div>
  );
}

export function CoverageBadge({ device }: {
  device: { warrantyStartDate: Date | null; warrantyEndDate: Date | null };
}) {
  const state = coverage(device);
  if (state === "UNKNOWN" || state === "FUTURE") {
    return <span className="text-xs text-gray-500">{state === "FUTURE" ? "هنوز شروع نشده" : "ثبت نشده"}</span>;
  }
  return <WarrantyBadge status={state} />;
}

export function DecisionBadge({ status }: { status: RegistrationStatus }) {
  const [label, color] = {
    APPROVED: ["تأیید شده", "bg-emerald-50 text-emerald-800"],
    REJECTED: ["رد شده", "bg-rose-50 text-rose-800"],
    PENDING: ["در انتظار تأیید", "bg-amber-50 text-amber-800"],
  }[status];
  return <span className={"inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs " + color}>{label}</span>;
}
