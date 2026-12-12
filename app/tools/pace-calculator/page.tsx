import { DEFAULT_KEY, getFuelProducts, toClient } from "@/lib/content/fuel";
import Calculator from "./calculator";

export const revalidate = 3600;

const gelKeys = [DEFAULT_KEY, "maurten-gel-100", "precision-fuel-pf-30-gel", "sis-go-isotonic-energy-gel", "maurten-gel-160"];

export default async function PaceCalculatorPage() {
  // The clock, splits and printer also work during a catalog outage.
  const products = await getFuelProducts().catch(() => []);
  const gels = gelKeys.flatMap(key =>
    products.filter(p => p.key === key && p.type === "gel" && p.carbs > 0 && p.caffeineMg === 0)
  );
  return <Calculator gels={toClient(gels)} />;
}
