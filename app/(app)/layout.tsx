import Rahmen from "../components/v2/Rahmen";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <Rahmen>{children}</Rahmen>;
}
