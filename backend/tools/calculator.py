import math
import re
from typing import Dict, Any, Optional
from backend.tools.base import BaseTool

def extract_math_expression(text: str) -> Optional[str]:
    """
    Extracts a clean arithmetic expression from free text or natural language.
    Examples:
      'calculate 5 + 10' -> '5 + 10'
      'what is 42 * 105' -> '42 * 105'
      '15 % 4'           -> '15 % 4'
    """
    if not text:
        return None
    # Strip common command prefixes
    cleaned = re.sub(r'(?i)\b(calculate|calc|what\s+is|solve|evaluate|compute|sum\s+of|add)\b', '', text).strip()
    # Match candidate math expressions containing digits and operators
    match = re.search(r'([\d\.\s\+\-\*\/\(\)\%]+)', cleaned)
    if match:
        expr = match.group(1).strip()
        # Must have at least one digit
        if re.search(r'\d', expr):
            return expr
    return None

class CalculatorTool(BaseTool):
    name = "calculator"
    description = "Perform mathematical calculations safely and instantly."
    permission_level = "LOW"

    async def validate(self, params: Dict[str, Any] = None, **kwargs) -> bool:
        p = params or kwargs
        raw = p.get("expression") or p.get("input_text", "")
        expr = extract_math_expression(str(raw))
        if not expr:
            return False
        # Allow only safe math characters
        if re.search(r'[^0-9\+\-\*\/\(\)\.\s\%]', expr):
            return False
        return True

    async def execute(self, params: Dict[str, Any] = None, **kwargs) -> Dict[str, Any]:
        p = params or kwargs
        raw = p.get("expression") or p.get("input_text", "")
        expr = extract_math_expression(str(raw))

        if not expr or not await self.validate({"expression": expr}):
            return {"success": False, "error": f"Invalid mathematical expression from input: '{raw}'"}

        try:
            allowed_names = {
                "math": math,
                "abs": abs,
                "round": round,
                "pow": pow,
                "sqrt": math.sqrt
            }
            # Evaluate using empty builtins for safety
            result = eval(expr, {"__builtins__": {}}, allowed_names)
            return {
                "success": True,
                "expression": expr,
                "result": result,
                "formatted": f"{expr} = {result}"
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
