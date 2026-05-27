import { RiggedAvatarWorkbench } from "@/components/atlas/rigged-avatar-workbench";

export const metadata = {
  title: "Avatar Asset Workbench — Atlas Mission Control",
  description: "Local-only visual workbench for previewing and aligning Atlas rigged avatar sprite assets before production approval.",
};

export default function AvatarWorkbenchPage() {
  return <RiggedAvatarWorkbench />;
}
