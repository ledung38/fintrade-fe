import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { RegisterModule } from "@/modules/auth/RegisterModule";

export const metadata = buildMetadata({
  title: "Sign Up",
  description: "Đăng ký tài khoản FinTrade Algorithmic Trading & Paper-Trading Terminal",
  path: "/register",
});

export default function RegisterPage() {
  return (
    <LayoutComponents hideFooter>
      <RegisterModule />
    </LayoutComponents>
  );
}
