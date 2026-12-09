import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { LoginModule } from "@/modules/auth/LoginModule";

export const metadata = buildMetadata({
  title: "Sign In",
  description: "Đăng nhập FinTrade Algorithmic Trading & Paper-Trading Terminal",
  path: "/login",
});

export default function LoginPage() {
  return (
    <LayoutComponents hideFooter>
      <LoginModule />
    </LayoutComponents>
  );
}
