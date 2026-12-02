const API_BASE_URL = "http://127.0.0.1:8000/api";
const ACCESS_TOKEN_KEY = "studyTrackAccessToken";
const REFRESH_TOKEN_KEY = "studyTrackRefreshToken";

const authPanel = document.getElementById("authPanel");
const authForm = document.getElementById("authForm");
const authEmail = document.getElementById("authEmail");
const authMessage = document.getElementById("authMessage");
const taskMessage = document.getElementById("taskMessage");
const taskList = document.getElementById("taskList");
const addTaskButton = document.getElementById("addTask");
const taskDialog = document.getElementById("taskDialog");
const taskForm = document.getElementById("taskForm");

async function fetchFromApi(path, options) {
  try {
    return await fetch(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Cannot reach Django at ${API_BASE_URL}. Start the backend and check that this page's origin is in CORS_ALLOWED_ORIGINS.`,
      );
    }
    throw error;
  }
}

async function request(path, options = {}, authenticated = true) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated) {
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  let response = await fetchFromApi(path, { ...options, headers });
  if (response.status === 401 && authenticated && await refreshAccessToken()) {
    headers.set("Authorization", `Bearer ${sessionStorage.getItem(ACCESS_TOKEN_KEY)}`);
    response = await fetchFromApi(path, { ...options, headers });
  }

  if (!response.ok) {
    const error = await responseMessage(response);
    if (response.status === 401 && authenticated) {
      clearSession();
      updateSignedInState(false);
    }
    throw new Error(error);
  }

  if (response.status === 204) return null;
  return response.json();
}

async function responseMessage(response) {
  try {
    const data = await response.json();
    if (typeof data === "string") return data;
    return Object.entries(data)
      .map(([field, messages]) => {
        const detail = Array.isArray(messages) ? messages.join(" ") : String(messages);
        return field === "detail" || field === "non_field_errors"
          ? detail
          : `${field}: ${detail}`;
      })
      .join(" ") || `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}

async function refreshAccessToken() {
  const refresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refresh) return false;

  const response = await fetchFromApi("/auth/token/refresh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!response.ok) return false;

  const data = await response.json();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access);
  return true;
}

function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
}

async function loadCategories() {
  const select = taskForm.elements.category;
  select.replaceChildren();
  const noCategory = document.createElement("option");
  noCategory.value = "";
  noCategory.textContent = "No category";
  select.append(noCategory);

  try {
    const categories = await request("/categories/");
    for (const category of categories) {
      const option = document.createElement("option");
      option.value = String(category.id);
      option.textContent = category.name;
      select.append(option);
    }
  } catch (error) {
    taskMessage.textContent = error.message;
  }
}

function updateSignedInState(isSignedIn) {
  authPanel.hidden = isSignedIn;
  addTaskButton.disabled = !isSignedIn;
  document.getElementById("signOut").hidden = !isSignedIn;
  if (!isSignedIn) {
    taskList.replaceChildren();
    updateStats([]);
  }
}

function updateStats(tasks) {
  document.getElementById("totalCount").textContent = String(tasks.length);
  document.getElementById("progressCount").textContent = String(
    tasks.filter((task) => task.status === "in_progress").length,
  );
  document.getElementById("completedCount").textContent = String(
    tasks.filter((task) => task.status === "completed").length,
  );
}

function setRegistrationMode(registering) {
  authEmail.hidden = !registering;
  authEmail.querySelector("input").required = registering;
  document.getElementById("registerAccount").hidden = registering;
  document.getElementById("loginAccount").textContent = registering ? "Create account" : "Sign in";
  document.getElementById("loginAccount").value = registering ? "register" : "login";
  document.getElementById("cancelRegistration").hidden = !registering;
  document.getElementById("authHeading").textContent = registering ? "Create an account" : "Sign in";
}

function renderTasks(tasks) {
  taskList.replaceChildren();
  if (tasks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No tasks yet. Add one to get started.";
    taskList.append(empty);
  }

  for (const task of tasks) {
    const item = document.createElement("article");
    item.className = "task";
    const details = document.createElement("div");
    const heading = document.createElement("strong");
    heading.textContent = task.title;
    const description = document.createElement("p");
    const parts = [];
    if (task.description) parts.push(task.description);
    if (task.due_date) {
      parts.push(`Due ${new Date(`${task.due_date}T00:00:00`).toLocaleDateString()}`);
    }
    if (task.priority) parts.push(`${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`);
    description.textContent = parts.join(" · ") || "No additional details";
    details.append(heading, description);

    const status = document.createElement("span");
    status.className = `status ${task.status}`;
    status.textContent = task.status.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    const actions = document.createElement("div");
    actions.className = "task-actions";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "task-action";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => openTaskDialog(task));
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "task-action danger";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteTask(task));
    actions.append(editButton, deleteButton);
    item.append(details, status, actions);
    taskList.append(item);
  }

  updateStats(tasks);
}

async function loadTasks() {
  taskMessage.textContent = "Loading your tasks…";
  taskMessage.className = "message";
  try {
    const tasks = await request("/tasks/");
    renderTasks(tasks);
    taskMessage.textContent = "";
  } catch (error) {
    taskMessage.textContent = error.message;
  }
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitter = event.submitter;
  const action = submitter ? submitter.value : "login";
  const formData = new FormData(authForm);
  const loginButton = document.getElementById("loginAccount");
  loginButton.disabled = true;
  const credentials = {
    username: formData.get("username").trim(),
    password: formData.get("password"),
  };
  authMessage.textContent = action === "register" ? "Creating your account…" : "Signing in…";

  try {
    if (action === "register") {
      await request("/auth/register/", {
        method: "POST",
        body: JSON.stringify({
          ...credentials,
          email: formData.get("email").trim(),
        }),
      }, false);
    }

    const tokens = await request("/auth/token/", {
      method: "POST",
      body: JSON.stringify(credentials),
    }, false);
    sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
    authForm.reset();
    authMessage.textContent = "";
    updateSignedInState(true);
    await loadCategories();
    await loadTasks();
  } catch (error) {
    authMessage.textContent = error.message;
  } finally {
    loginButton.disabled = false;
  }
});

document.getElementById("signOut").addEventListener("click", () => {
  clearSession();
  updateSignedInState(false);
  setRegistrationMode(false);
  authMessage.textContent = "You have signed out.";
});

document.getElementById("registerAccount").addEventListener("click", () => {
  setRegistrationMode(true);
  authMessage.textContent = "";
});

document.getElementById("cancelRegistration").addEventListener("click", () => {
  setRegistrationMode(false);
  authMessage.textContent = "";
});

addTaskButton.addEventListener("click", () => {
  taskForm.reset();
  taskForm.elements.task_id.value = "";
  document.getElementById("taskDialogHeading").textContent = "Add a task";
  taskForm.elements.status.value = "pending";
  taskDialog.showModal();
});

function openTaskDialog(task) {
  taskForm.reset();
  taskForm.elements.task_id.value = String(task.id);
  taskForm.elements.title.value = task.title;
  taskForm.elements.description.value = task.description || "";
  taskForm.elements.due_date.value = task.due_date || "";
  taskForm.elements.priority.value = task.priority;
  taskForm.elements.status.value = task.status;
  taskForm.elements.category.value = task.category ? String(task.category) : "";
  document.getElementById("taskDialogHeading").textContent = "Edit task";
  taskDialog.showModal();
}

async function deleteTask(task) {
  if (!window.confirm(`Delete "${task.title}"?`)) return;
  taskMessage.textContent = "Deleting task…";
  try {
    await request(`/tasks/${task.id}/`, { method: "DELETE" });
    await loadTasks();
  } catch (error) {
    taskMessage.textContent = error.message;
  }
}

document.getElementById("cancelTask").addEventListener("click", () => taskDialog.close());

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(taskForm);
  const submitButton = document.getElementById("saveTask");
  submitButton.disabled = true;
  taskMessage.textContent = "Saving task…";
  try {
    const taskId = formData.get("task_id");
    await request(taskId ? `/tasks/${taskId}/` : "/tasks/", {
      method: taskId ? "PATCH" : "POST",
      body: JSON.stringify({
        title: formData.get("title").trim(),
        description: formData.get("description").trim(),
        due_date: formData.get("due_date") || null,
        priority: formData.get("priority"),
        status: formData.get("status"),
        category: formData.get("category") ? Number(formData.get("category")) : null,
      }),
    });
    taskDialog.close();
    await loadTasks();
  } catch (error) {
    taskMessage.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

setRegistrationMode(false);
updateSignedInState(Boolean(sessionStorage.getItem(ACCESS_TOKEN_KEY)));
if (sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
  loadCategories();
  loadTasks();
}
