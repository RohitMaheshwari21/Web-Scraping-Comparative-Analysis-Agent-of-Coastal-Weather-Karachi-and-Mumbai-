import requests
import pandas as pd
from io import StringIO
from datetime import datetime, timedelta
import time
import os


# Create data folder if missing
DATA_DIR = "data"
os.makedirs(DATA_DIR, exist_ok=True)

headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
}


# Scrape past 14 days (hourly history)

def scrape_past_14(city, country, output_file):
    base_url = f"https://www.timeanddate.com/weather/{country}/{city}/historic"
    all_days_data = []

    # Loop through past 14 days
    for i in range(1, 15):
        date_str = (datetime.now() - timedelta(days=i)).strftime('%Y%m%d')
        url = f"{base_url}?hd={date_str}"
        print(f"Scraping History: {url}")

        response = requests.get(url, headers=headers)
        try:
            tables = pd.read_html(StringIO(response.text))
            day_table = None

            for table in tables:
                if any("Time" in str(col) for col in table.columns):
                    day_table = table
                    break

            if day_table is not None:
                # Add date column
                day_table['Date'] = (datetime.now() - timedelta(days=i)).date()
                all_days_data.append(day_table)

            time.sleep(1)  # polite delay

        except Exception as e:
            print(f"Error on {date_str}: {e}")

    if all_days_data:
        final_df = pd.concat(all_days_data, ignore_index=True)
        output_path = os.path.join(DATA_DIR, output_file)
        final_df.to_csv(output_path, index=False)
        print(f"Successfully saved 14 days of history to {output_path}")


# Scrape next 14 days (daily forecast)

def scrape_future_14(city, country, output_file):
    url = f"https://www.timeanddate.com/weather/{country}/{city}/ext"
    print(f"Scraping Forecast: {url}")

    response = requests.get(url, headers=headers)
    tables = pd.read_html(StringIO(response.text))

    forecast_table = None
    for table in tables:
        col_names = [str(col) for col in table.columns]
        if any("Day" in col for col in col_names):
            forecast_table = table
            break

    if forecast_table is not None:
        output_path = os.path.join(DATA_DIR, output_file)
        forecast_table.to_csv(output_path, index=False)
        print(f"Saved {output_path}")
    else:
        print("Forecast table not found!")


# Script Execution

scrape_future_14("karachi", "pakistan", "karachi_future_14.csv")
scrape_future_14("mumbai", "india", "mumbai_future_14.csv")

scrape_past_14("karachi", "pakistan", "karachi_past_14.csv")
scrape_past_14("mumbai", "india", "mumbai_past_14.csv")
