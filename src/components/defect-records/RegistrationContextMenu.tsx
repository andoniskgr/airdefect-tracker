import { ReactNode } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { FileText, History, Milestone, Printer, Settings } from "lucide-react";

interface RegistrationContextMenuProps {
  children: ReactNode;
  onDefectServiceOrder: () => void;
  onMelServiceOrder: () => void;
  onTimeline: () => void;
  onPrint: () => void;
  showPrint?: boolean;
  onHistory: () => void;
  onManagerial: () => void;
}

export const RegistrationContextMenu = ({
  children,
  onDefectServiceOrder,
  onMelServiceOrder,
  onTimeline,
  onPrint,
  showPrint = true,
  onHistory,
  onManagerial,
}: RegistrationContextMenuProps) => {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <FileText className="mr-2 h-4 w-4" />
            Service Order
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem onSelect={onDefectServiceOrder}>
              Defect
            </ContextMenuItem>
            <ContextMenuItem onSelect={onMelServiceOrder}>MEL</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuItem onSelect={onTimeline}>
          <Milestone className="mr-2 h-4 w-4" />
          Timeline
        </ContextMenuItem>
        <ContextMenuItem onSelect={onHistory}>
          <History className="mr-2 h-4 w-4" />
          History
        </ContextMenuItem>
        {showPrint && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={onPrint}>
              <Printer className="mr-2 h-4 w-4" />
              Print
            </ContextMenuItem>
          </>
        )}
        <ContextMenuItem onSelect={onManagerial}>
          <Settings className="mr-2 h-4 w-4" />
          Managerial
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
