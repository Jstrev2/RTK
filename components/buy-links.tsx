import ShopLink from "@/components/shop-link";
import { shopLinks, topShopLinks } from "@/lib/store-links";

type Props = {
  id: string;
  name: string;
  brand: string;
  /** Where the buttons are, for the click report: "shoe", "compare" or "best". */
  from: string;
  /** At most this many buttons in a short row, for comparisons and lists. The page says the commission line once, next to them. */
  compact?: number;
};

export const COMMISSION_NOTE = "Runner Toolkit may earn a commission from store links. It never changes your price or how we rank shoes.";

export default function BuyLinks({ id, name, brand, from, compact }: Props) {
  if (compact) {
    return (
      <div className="buy-links-compact">
        {topShopLinks({ id, name, brand }, compact).map((link) => (
          <ShopLink key={link.url} link={link} shoe={name} brand={brand} from={from} className="btn btn-xs btn-secondary">
            {link.exact ? link.label : `Search ${link.label}`}
          </ShopLink>
        ))}
      </div>
    );
  }

  const { exact, search } = shopLinks({ id, name, brand });
  return (
    <div className="stack">
      <strong>{exact.length ? "Check sizes and today's price" : "Search for this shoe"}</strong>
      {(["all", "men", "women"] as const).map((size) => {
        const row = exact.filter((link) => link.size === size);
        if (!row.length) return null;
        const label = { all: "", men: "Men's", women: "Women's" }[size];
        return (
          <div key={size} className="shop-row">
            {label ? <span>{label}</span> : null}
            {row.map((link) => (
              <ShopLink key={link.url} link={link} shoe={name} brand={brand} from={from} className={`btn ${link === exact[0] ? "btn-primary" : "btn-secondary"}`}>
                {label ? <span className="sr-only">{label} at </span> : null}
                {link.store}
              </ShopLink>
            ))}
          </div>
        );
      })}
      {exact.length ? <span className="brand-sub">Or search another store:</span> : null}
      <div className="tag-grid">
        {search.map((link) => (
          <ShopLink key={link.url} link={link} shoe={name} brand={brand} from={from} className={`btn btn-secondary${exact.length ? " btn-xs" : ""}`}>
            {link.label}
          </ShopLink>
        ))}
      </div>
      <p className="brand-sub">{COMMISSION_NOTE}</p>
    </div>
  );
}
