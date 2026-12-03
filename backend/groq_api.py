from groq import Groq
import os
from dotenv import load_dotenv

load_dotenv(".env")
client = Groq(api_key=os.environ.get("GROQ_API") or "not-configured", timeout=30, max_retries=1)
