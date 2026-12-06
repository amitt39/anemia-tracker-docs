export default function DemoStatsGrid({ items }) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return (
    <dl className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          className="rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] px-3 py-4 text-center sm:px-4"
          key={item.label}
        >
          <dt className="mt-1 text-sm leading-5 text-[#514348]">{item.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#59253e]">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
