from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework import status
from .models import Category, Task

User = get_user_model()

class TaskApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="student1", password="StrongPass123!")
        self.client.force_authenticate(user=self.user)

    def test_user_can_create_and_list_own_task(self):
        response = self.client.post("/api/tasks/", {"title": "Study Django", "status": "pending"})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Task.objects.filter(owner=self.user).count(), 1)
        list_response = self.client.get("/api/tasks/")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_user_cannot_see_another_users_task(self):
        other = User.objects.create_user(username="student2", password="StrongPass123!")
        Task.objects.create(owner=other, title="Private task")
        response = self.client.get("/api/tasks/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 0)

    def test_user_cannot_attach_another_users_category(self):
        other = User.objects.create_user(username="student3", password="StrongPass123!")
        category = Category.objects.create(owner=other, name="Private")
        response = self.client.post(
            "/api/tasks/",
            {"title": "Invalid category", "category": category.id},
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_user_can_update_and_delete_own_task(self):
        task = Task.objects.create(owner=self.user, title="Original")
        response = self.client.patch(
            f"/api/tasks/{task.id}/",
            {"title": "Updated", "status": "completed"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        task.refresh_from_db()
        self.assertEqual(task.title, "Updated")
        self.assertEqual(task.status, "completed")
        response = self.client.delete(f"/api/tasks/{task.id}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Task.objects.filter(id=task.id).exists())
