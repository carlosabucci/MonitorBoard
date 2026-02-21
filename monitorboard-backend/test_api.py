import requests

url = "http://localhost:3000/users"

data = {
    "name": "Carlos",
    "email": "carlos@email.com"
}

response = requests.post(url, json=data)

print("Status:", response.status_code)
print("JSON:", response.json())
