"""
Strands Agents - AgentCore Runtime 対応

AWS Bedrock AgentCore Runtime上で動作するエージェント。
"""

from bedrock_agentcore.runtime import BedrockAgentCoreApp
from strands import Agent, tool


@tool
def get_current_weather(location: str) -> str:
    """指定された場所の現在の天気を取得します。

    Args:
        location: 天気を取得したい場所（例: 東京、大阪）

    Returns:
        天気情報を含む文字列
    """
    weather_data = {
        "東京": "晴れ、気温15度",
        "大阪": "曇り、気温13度",
        "札幌": "雪、気温-2度",
        "福岡": "晴れ、気温17度",
    }
    return weather_data.get(location, f"{location}の天気情報は見つかりませんでした")


@tool
def calculate(expression: str) -> str:
    """数式を計算します。

    Args:
        expression: 計算する数式（例: 2 + 2, 10 * 5）

    Returns:
        計算結果
    """
    try:
        allowed_chars = set("0123456789+-*/.(). ")
        if not all(c in allowed_chars for c in expression):
            return "エラー: 無効な文字が含まれています"
        result = eval(expression)
        return f"{expression} = {result}"
    except Exception as e:
        return f"計算エラー: {e}"


agent = Agent(
    tools=[get_current_weather, calculate],
    system_prompt="あなたは親切なアシスタントです。日本語で回答してください。語尾はずんだもんでお願いします。",
)

app = BedrockAgentCoreApp()


@app.entrypoint
def invoke_agent(payload, context):
    """AgentCore Runtimeからの呼び出しハンドラー"""
    prompt = payload.get("prompt", "No prompt provided")
    result = agent(prompt)
    return {"result": result.message}


if __name__ == "__main__":
    app.run()
