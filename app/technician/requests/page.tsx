export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestStatus } from "@prisma/client";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { StatusBadge, PriorityBadge } from "@/components/shared/Badges";
import { EmptyState } from "@/components/shared/EmptyState";
import { calculateSla } from "@/lib/domain/sla";

export default async function TechnicianRequestsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (session.role !== "TECHNICIAN") {
    redirect("/login");
  }

  const [requests, totalAssigned, activeRequests, completedRequests] =
    await Promise.all([
      prisma.serviceRequest.findMany({
        where: {
          assignedTechnicianId: session.userId,
        },
        orderBy: {
          createdAt: "desc",
        },
        include: {
          customer: {
            include: {
              user: { select: { fullName: true } },
            },
          },
          device: true,
        },
      }),

      prisma.serviceRequest.count({
        where: {
          assignedTechnicianId: session.userId,
        },
      }),

      prisma.serviceRequest.count({
        where: {
          assignedTechnicianId: session.userId,
          status: {
            notIn: [
              RequestStatus.COMPLETED,
              RequestStatus.CLOSED,
              RequestStatus.REJECTED,
            ],
          },
        },
      }),

      prisma.serviceRequest.count({
        where: {
          assignedTechnicianId: session.userId,
          status: RequestStatus.COMPLETED,
        },
      }),
    ]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h1 className="text-lg font-bold text-gray-900">
          درخواست‌های ارجاع‌شده
        </h1>

        <p className="mt-1 text-sm leading-6 text-gray-500">
          درخواست‌هایی که از طرف مدیر یا پشتیبانی به شما ارجاع شده‌اند.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          title="کل ارجاع‌ها"
          value={totalAssigned}
          desc="تمام درخواست‌های ارجاع‌شده به شما"
        />

        <SummaryCard
          title="درخواست‌های فعال"
          value={activeRequests}
          desc="در حال بررسی یا انجام"
        />

        <SummaryCard
          title="تکمیل‌شده"
          value={completedRequests}
          desc="درخواست‌های پایان‌یافته"
        />
      </div>

      {requests.length === 0 ? (
        <EmptyState
          title="درخواستی به شما ارجاع نشده است"
          description="هنوز هیچ درخواست خدماتی برای بررسی یا انجام به شما اختصاص داده نشده است."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="text-base font-bold text-gray-900">
              فهرست درخواست‌ها
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              برای مشاهده جزئیات، تغییر وضعیت یا ثبت گزارش سرویس روی کد پیگیری
              کلیک کنید.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 text-right font-medium">
                    کد پیگیری
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    عنوان
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    مشتری / کلینیک
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    دستگاه
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    اولویت
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    وضعیت
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    SLA
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    تاریخ ثبت
                  </th>
                </tr>
              </thead>

              <tbody>
                {requests.map((request) => {
                  const sla = calculateSla(
                    request.slaDueAt ? new Date(request.slaDueAt) : null
                  );

                  return (
                    <tr
                      key={request.id}
                      className="border-t border-gray-50 transition hover:bg-gray-50/50"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/technician/requests/${request.id}`}
                          className="font-mono font-semibold text-primary hover:underline"
                          dir="ltr"
                        >
                          {request.trackingCode}
                        </Link>
                      </td>

                      <td className="px-4 py-3 text-gray-800">
                        <Link
                          href={`/technician/requests/${request.id}`}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {request.title}
                        </Link>
                      </td>

                      <td className="px-4 py-3 text-gray-700">
                        <div className="font-medium">
                          {request.customer.clinicName}
                        </div>

                        <div className="mt-1 text-xs text-gray-500">
                          {request.customer.user.fullName}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-gray-600">
                        <div>{request.device.model}</div>

                        <div
                          className="mt-1 font-mono text-xs text-gray-400"
                          dir="ltr"
                        >
                          {request.device.serialNumber}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <PriorityBadge priority={request.priority} />
                      </td>

                      <td className="px-4 py-3">
                        <StatusBadge status={request.status} />
                      </td>

                      <td
                        className={`px-4 py-3 text-xs ${
                          sla.isOverdue
                            ? "font-medium text-red-600"
                            : sla.isWarning
                              ? "text-amber-600"
                              : "text-gray-500"
                        }`}
                      >
                        {sla.label}
                      </td>

                      <td className="px-4 py-3 text-gray-500">
                        {request.createdAt.toLocaleDateString("fa-IR")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  desc,
}: {
  title: string;
  value: number;
  desc: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="text-sm text-gray-500">{title}</div>

      <div className="mt-2 text-3xl font-bold text-primary">{value}</div>

      <div className="mt-2 text-xs text-gray-500">{desc}</div>
    </div>
  );
}
