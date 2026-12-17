export function DevicesEmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center shadow-sm">
      <h2 className="font-bold text-gray-900">هنوز دستگاه تأییدشده‌ای ندارید</h2>
      <p className="mt-3 text-sm leading-6 text-gray-500">
        از «درخواست ثبت دستگاه» مدل و شماره سریال را ارسال کنید. پس از تأیید، امکان ثبت درخواست خدمات فعال می‌شود.
      </p>
    </div>
  );
}
