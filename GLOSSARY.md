# Tasks MCP

A multi-tenant company task management system with role-based visibility, explicit task sharing, a web dashboard, and an MCP server.

## Language

**Company**:
A tenant organization that owns **Members** and **Tasks**, isolated from all other **Companies**.
_Avoid_: Organization, workspace, tenant

**Member**:
An authenticated person belonging to a **Company**, assigned a single **Role**.
_Avoid_: User (when referring to a person of any role), account, employee

**Role**:
The permission level assigned to a **Member** within their **Company**: **Owner**, **Manager**, or **User**.

**Owner**:
The highest **Role**, with full visibility and edit rights over all **Tasks** in the **Company** and exclusive authority to manage **Members** and their **Roles**.

**Manager**:
A **Role** that can view other **Managers'** **Tasks** and view and edit **Users'** **Tasks**, with no visibility into **Owners'** **Tasks** unless granted via a **Task Share**.

**User**:
The base-level **Role** that can view and edit only their own **Tasks** and **Tasks** granted via a **Task Share**, while still able to view the **Company** **Member** directory.
_Avoid_: Member (when referring specifically to the base role)

**Task**:
A unit of work within a **Company** with a creator, an assignee, a status (`pending`, `in_progress`, `completed`), a priority (`low`, `medium`, `high`), and an optional calendar due date.
_Avoid_: Todo, item, ticket

**Task Share**:
An explicit grant giving a **Member** view and edit access to a **Task**, overriding **Role**-based visibility restrictions.
