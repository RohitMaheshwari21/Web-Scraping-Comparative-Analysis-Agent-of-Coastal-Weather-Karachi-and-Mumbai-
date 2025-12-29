import pandas as pd
import os


# Paths

DATA_DIR = "data"
CLEAN_DIR = "data/cleaned"
os.makedirs(CLEAN_DIR, exist_ok=True)


# Helper: load CSV with 2 header rows

def load_weather_csv(path):
    df = pd.read_csv(path, header=[0, 1])

    # Flatten multi-level columns
    df.columns = [
        f"{str(a).strip()}_{str(b).strip()}"
        if "unnamed" not in str(a).lower()
        else str(b).strip()
        for a, b in df.columns
    ]

    # Standardize names
    df.columns = (
        df.columns
        .str.lower()
        .str.replace(" ", "_")
        .str.replace("__", "_")
        .str.strip("_")
    )

    return df


# Load all CSV files

karachi_past = load_weather_csv(os.path.join(DATA_DIR, "karachi_past_14.csv"))
karachi_future = load_weather_csv(os.path.join(DATA_DIR, "karachi_future_14.csv"))

mumbai_past = load_weather_csv(os.path.join(DATA_DIR, "mumbai_past_14.csv"))
mumbai_future = load_weather_csv(os.path.join(DATA_DIR, "mumbai_future_14.csv"))

# Merge past + future PER CITY

karachi_df = pd.concat([karachi_past, karachi_future], ignore_index=True)
mumbai_df = pd.concat([mumbai_past, mumbai_future], ignore_index=True)

# Add city column

karachi_df["city"] = "Karachi"
mumbai_df["city"] = "Mumbai"


# Merge both cities

df = pd.concat([karachi_df, mumbai_df], ignore_index=True)

print("Columns after flattening:", list(df.columns))


# Rename Columns

COLUMN_MAP = {
    "conditions_day": "day_or_time",
    "conditions_time": "time",
    "conditions_temp": "temperature",
    "conditions_weather": "weather",
    "comfort_feels_like": "feels_like",
    "comfort_wind": "wind",
    "comfort_humidity": "humidity",
    "barometer_barometer": "pressure",
    "visibility_visibility": "visibility",
    "precipitation_chance": "rain_chance",
    "precipitation_amount": "rain_amount",
    "sun_uv": "uv_index",
    "sun_sunrise": "sunrise",
    "sun_sunset": "sunset",
    "date_date": "date"
}

df = df.rename(columns={k: v for k, v in COLUMN_MAP.items() if k in df.columns})


# Parse date

if "date" in df.columns:
    df["date"] = pd.to_datetime(df["date"], errors="coerce")


# Create datetime for past data

if "date" in df.columns and "day_or_time" in df.columns:
    df["datetime"] = pd.to_datetime(
        df["date"].astype(str) + " " + df["day_or_time"].astype(str),
        errors="coerce"
    )


# Safe numeric cleaning

def clean_numeric(series):
    return pd.to_numeric(
        series.astype(str).str.replace(r"[^\d.\-]", "", regex=True),
        errors="coerce"
    )

numeric_cols = [
    "temperature",
    "feels_like",
    "humidity",
    "pressure",
    "rain_chance",
    "rain_amount",
    "uv_index"
]

for col in numeric_cols:
    if col in df.columns:
        df[col] = clean_numeric(df[col])


# Final cleanup

df = df.drop_duplicates()

if "datetime" in df.columns:
    df = df.dropna(subset=["datetime"])
elif "date" in df.columns:
    df = df.dropna(subset=["date"])


# Save cleaned dataset

output_path = os.path.join(CLEAN_DIR, "coastal_weather_cleaned.csv")
df.to_csv(output_path, index=False)

print("✅ Cleaned data saved correctly at:", output_path)
