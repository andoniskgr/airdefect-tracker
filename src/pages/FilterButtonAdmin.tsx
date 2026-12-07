import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useFilterButtons } from "@/hooks/useFilterButtons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/utils/firebaseDB";
import {
  describeFilterButton,
  describeRecordActions,
  describeUserFilterAccess,
  moveFilterButton,
  parseHiddenRecordActions,
  removeFilterButton,
  upsertFilterButton,
  withUpdatedButtonAccess,
  type FilterButtonConfig,
  type FilterButtonGroup,
  type RecordActionButton,
} from "@/utils/filterButtonLogic";
import {
  describeHiddenRecordFields,
  parseHiddenRecordFields,
  withUpdatedHiddenFields,
  type HideableRecordField,
} from "@/utils/recordFieldVisibility";
import {
  filterButtonErrorMessage,
  removeFilterButtonFromUsers,
  saveFilterButtonCatalog,
} from "@/utils/filterButtons";
import { FilterButtonEditorDialog } from "@/components/admin/FilterButtonEditorDialog";
import {
  UserFilterAccessDialog,
  type FilterAccessUser,
} from "@/components/admin/UserFilterAccessDialog";

const FilterButtonAdmin = () => {
  const { userData } = useAuth();
  const { buttons, ready, fromDatabase, error } = useFilterButtons();
  const isAdmin = userData?.role === "admin";
  const [users, setUsers] = useState<FilterAccessUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<FilterButtonConfig | null>(null);
  const [createGroup, setCreateGroup] = useState<FilterButtonGroup>("status");
  const [pendingDelete, setPendingDelete] = useState<FilterButtonConfig | null>(
    null
  );
  const [accessUser, setAccessUser] = useState<FilterAccessUser | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    const loadUsers = async () => {
      try {
        setUsersLoading(true);
        const usersSnapshot = await getDocs(
          query(collection(db, "users"), orderBy("createdAt", "desc"))
        );
        setUsers(
          usersSnapshot.docs.map((userDoc) => {
            const data = userDoc.data();
            return {
              id: userDoc.id,
              email: data.email ?? "",
              userCode: data.userCode ?? "",
              allowedFilterButtonIds: Array.isArray(data.allowedFilterButtonIds)
                ? data.allowedFilterButtonIds
                : undefined,
              hiddenRecordActions: parseHiddenRecordActions(
                data.hiddenRecordActions
              ),
              hiddenRecordFields: parseHiddenRecordFields(
                data.hiddenRecordFields
              ),
            };
          })
        );
      } catch {
        toast.error("Failed to load users");
      } finally {
        setUsersLoading(false);
      }
    };
    loadUsers();
  }, [isAdmin]);

  const persist = async (
    next: FilterButtonConfig[],
    successMessage?: string
  ) => {
    try {
      setSaving(true);
      await saveFilterButtonCatalog(
        next,
        userData?.email || userData?.userCode || "admin"
      );
      if (successMessage) toast.success(successMessage);
    } catch (saveError) {
      toast.error(filterButtonErrorMessage(saveError, "save filter buttons"));
      throw saveError;
    } finally {
      setSaving(false);
    }
  };

  const openCreate = (group: FilterButtonGroup) => {
    setEditing(null);
    setCreateGroup(group);
    setEditorOpen(true);
  };

  const openEdit = (button: FilterButtonConfig) => {
    setEditing(button);
    setCreateGroup(button.group);
    setEditorOpen(true);
  };

  const handleEditorSubmit = async (button: FilterButtonConfig) => {
    const next = upsertFilterButton(buttons, button);
    try {
      await persist(
        next,
        editing ? `Saved ${button.label}` : `Created ${button.label}`
      );
      setEditorOpen(false);
    } catch {
      // persist already toasted
    }
  };

  const handleMove = async (button: FilterButtonConfig, direction: -1 | 1) => {
    const next = moveFilterButton(buttons, button.id, direction);
    if (next === buttons) return;
    const changed = next.some(
      (item, index) => item.id !== buttons[index]?.id
    );
    if (!changed) return;
    try {
      await persist(next);
    } catch {
      // persist already toasted
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    const next = removeFilterButton(buttons, removed.id);
    try {
      await persist(next, `Removed ${removed.label}`);
      try {
        await removeFilterButtonFromUsers(removed.id);
      } catch {
        toast.error(
          "The button was removed. Open a user's filters and save again if their list still mentions it."
        );
      }
      setPendingDelete(null);
    } catch {
      // persist already toasted
    }
  };

  const handleAccessSaved = (
    userId: string,
    allowedIds: string[] | null,
    hiddenRecordActions: RecordActionButton[],
    hiddenRecordFields: HideableRecordField[]
  ) => {
    setUsers((current) =>
      current.map((user) =>
        user.id === userId
          ? withUpdatedHiddenFields(
              withUpdatedButtonAccess(user, allowedIds, hiddenRecordActions),
              hiddenRecordFields
            )
          : user
      )
    );
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-700 text-white p-4 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-center text-red-600">
              Access Denied
            </CardTitle>
            <CardDescription className="text-center">
              You don&apos;t have permission to access this page. Admin access
              required.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const renderButtonTable = (group: FilterButtonGroup, title: string) => {
    const groupButtons = buttons.filter((button) => button.group === group);
    return (
      <Card className="bg-slate-800 border-slate-600">
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-white">{title}</CardTitle>
            <CardDescription>
              {group === "status"
                ? "These buttons narrow records by status flags."
                : "These buttons narrow records by public or private."}
            </CardDescription>
          </div>
          <Button
            onClick={() => openCreate(group)}
            disabled={saving || !ready}
            className="bg-white text-slate-800 hover:bg-slate-100"
          >
            <Plus className="mr-2 h-4 w-4" />
            New button
          </Button>
        </CardHeader>
        <CardContent>
          {groupButtons.length === 0 ? (
            <p className="text-sm text-slate-300">
              No buttons in this group. Defect Records will not filter this part.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-600">
                    <TableHead className="text-slate-300">Button</TableHead>
                    <TableHead className="text-slate-300">Role</TableHead>
                    <TableHead className="text-slate-300 text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupButtons.map((button, index) => (
                    <TableRow key={button.id} className="border-slate-600">
                      <TableCell className="font-semibold uppercase text-white">
                        {button.label}
                      </TableCell>
                      <TableCell className="text-slate-300">
                        {describeFilterButton(button)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            className="bg-white text-slate-800"
                            disabled={saving || index === 0}
                            onClick={() => handleMove(button, -1)}
                            aria-label={`Move ${button.label} up`}
                          >
                            <ChevronUp className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="bg-white text-slate-800"
                            disabled={saving || index === groupButtons.length - 1}
                            onClick={() => handleMove(button, 1)}
                            aria-label={`Move ${button.label} down`}
                          >
                            <ChevronDown className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="bg-white text-slate-800"
                            disabled={saving}
                            onClick={() => openEdit(button)}
                            aria-label={`Edit ${button.label}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="destructive"
                            disabled={saving}
                            onClick={() => setPendingDelete(button)}
                            aria-label={`Remove ${button.label}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-slate-700 text-white p-4">
      <div className="container mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <SlidersHorizontal className="h-7 w-7" />
            Filter Buttons
          </h1>
          <p className="mt-2 max-w-3xl text-slate-200">
            Create, edit, or remove the buttons on Defect Records, and choose
            the role of each button. Then choose which of those buttons each
            user can use.
          </p>
        </div>

        {!fromDatabase && ready && !error && (
          <div className="rounded-md border border-slate-500 bg-slate-800 px-4 py-3 text-sm text-slate-200">
            These are the built-in buttons. The first create, edit, remove, or
            reorder saves them for everyone.
          </div>
        )}
        {error === "permission" && (
          <div className="rounded-md border border-red-400 bg-red-950/40 px-4 py-3 text-sm text-red-100">
            Filter buttons could not be loaded from the database. Deploy the
            latest Firestore rules, then refresh this page.
          </div>
        )}

        {renderButtonTable("status", "Status buttons")}
        {renderButtonTable("visibility", "Visibility buttons")}

        <Card className="bg-slate-800 border-slate-600">
          <CardHeader>
            <CardTitle className="text-white">What each user sees</CardTitle>
            <CardDescription>
              Each user can keep every filter button, or a list you choose.
              Excel, Print, checkboxes, and time fields can be hidden on their
              own.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usersLoading ? (
              <p className="text-slate-300">Loading users...</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-600">
                      <TableHead className="text-slate-300">User code</TableHead>
                      <TableHead className="text-slate-300">Email</TableHead>
                      <TableHead className="text-slate-300">Buttons</TableHead>
                      <TableHead className="text-slate-300 text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((user) => (
                      <TableRow key={user.id} className="border-slate-600">
                        <TableCell className="font-mono text-white">
                          {user.userCode}
                        </TableCell>
                        <TableCell className="text-white">{user.email}</TableCell>
                        <TableCell className="text-slate-200">
                          <div className="flex flex-col items-start gap-1">
                            <span>
                              {describeUserFilterAccess(
                                user.allowedFilterButtonIds,
                                buttons
                              )}
                            </span>
                            <span className="text-xs text-slate-400">
                              {describeRecordActions(user.hiddenRecordActions)}
                            </span>
                            <span className="text-xs text-slate-400">
                              {describeHiddenRecordFields(user.hiddenRecordFields)}
                            </span>
                            {Array.isArray(user.allowedFilterButtonIds) && (
                              <Badge
                                variant="outline"
                                className="border-amber-300 text-amber-200"
                              >
                                Custom
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="bg-white text-slate-800"
                            onClick={() => setAccessUser(user)}
                          >
                            Edit access
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <FilterButtonEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        buttons={buttons}
        editing={editing}
        defaultGroup={createGroup}
        busy={saving}
        onSubmit={handleEditorSubmit}
      />

      <UserFilterAccessDialog
        user={accessUser}
        open={accessUser !== null}
        onOpenChange={(open) => {
          if (!open) setAccessUser(null);
        }}
        buttons={buttons}
        onSaved={handleAccessSaved}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {pendingDelete?.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              This button will disappear from Defect Records. Users who were
              limited to selected buttons will lose this one.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
              disabled={saving}
            >
              Remove button
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default FilterButtonAdmin;
