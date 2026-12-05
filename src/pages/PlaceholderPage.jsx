import Breadcrumb from "../components/Breadcrumb.jsx";

export default function PlaceholderPage({ title }) {
  return (
    <article>
      <Breadcrumb />
      <h1 className="text-4xl font-semibold tracking-[-0.03em] text-[#59253e]">
        {title}
      </h1>
      <p className="mt-4 text-base leading-7 text-[#514348]">
        Documentation coming soon.
      </p>
    </article>
  );
}
