from unittest.mock import patch

from django.db import OperationalError
from django.test import TestCase
from django.urls import reverse


class DatabaseHealthTests(TestCase):
    def test_healthy_database(self):
        response = self.client.get(reverse("api-health"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})
        self.assertIn("no-store", response.headers["Cache-Control"])

    def test_unavailable_database(self):
        with patch("api.health.connection.cursor", side_effect=OperationalError):
            response = self.client.get(reverse("api-health"))
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})
        self.assertIn("no-store", response.headers["Cache-Control"])
